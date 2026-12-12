"""Code-only rollout for the demo. Requires operator AWS credentials and boto3."""

import argparse
import base64
import hashlib
import json
import urllib.request
from pathlib import Path

import boto3


def digest(code):
    return base64.b64encode(hashlib.sha256(code).digest()).decode()


def deploy(client, name, code, revision):
    client.update_function_code(FunctionName=name, ZipFile=code, RevisionId=revision)
    client.get_waiter("function_updated_v2").wait(FunctionName=name)
    current = client.get_function_configuration(FunctionName=name)
    if current["CodeSha256"] != digest(code) or current["LastUpdateStatus"] != "Successful":
        raise RuntimeError(f"{name} hash or update status mismatch")
    print(name, "verified", current["CodeSha256"], flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("artifact", type=Path)
    parser.add_argument("sha256", help="Reviewed base64 SHA256")
    parser.add_argument("targets", nargs="+", help="function suffix=expected revision ID")
    args = parser.parse_args()
    code = args.artifact.read_bytes()
    if digest(code) != args.sha256:
        parser.error("Unreviewed artifact")
    client = boto3.client("lambda", region_name="us-east-1")
    previous = {}
    try:
        for target in args.targets:
            suffix, revision = target.split("=", 1)
            if suffix not in {"api", "proposal_writer", "ingest", "upsert"}:
                raise ValueError("Unexpected target")
            name = "govcon-captureos-demo-" + suffix
            current = client.get_function_configuration(FunctionName=name)
            if current["RevisionId"] != revision:
                raise RuntimeError(f"{name} changed since review")
            if current["CodeSha256"] == args.sha256:
                continue
            version = client.publish_version(FunctionName=name, RevisionId=revision,
                                             CodeSha256=current["CodeSha256"])["Version"]
            previous[name] = (version, current["CodeSha256"])
            print(name, "rollback version", version, flush=True)
            updated = client.get_function_configuration(FunctionName=name)
            if updated["CodeSha256"] != current["CodeSha256"]:
                raise RuntimeError("Code changed during publish")
            deploy(client, name, code, updated["RevisionId"])
        # Exercise imports and a read-only database route before accepting an API update.
        if "govcon-captureos-demo-api" in previous:
            with urllib.request.urlopen("https://n2qx0wcyg8.execute-api.us-east-1.amazonaws.com/api/v1/customer-teams",
                                        timeout=30) as response:
                if not json.load(response):
                    raise RuntimeError("Empty customer teams response")
    except Exception:
        for name, (version, expected) in reversed(previous.items()):
            current = client.get_function_configuration(FunctionName=name)
            if current["CodeSha256"] != args.sha256:
                continue
            source = client.get_function(FunctionName=name, Qualifier=version)["Code"]
            with urllib.request.urlopen(source["Location"], timeout=30) as response:
                original = response.read()
            if digest(original) != expected:
                raise RuntimeError("Rollback artifact hash mismatch")
            deploy(client, name, original, current["RevisionId"])
        raise


if __name__ == "__main__":
    main()
