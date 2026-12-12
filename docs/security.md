# Security Model

## Current Public Demo

The public demo uses demo tenant headers so reviewers can exercise the workspace without account setup. This is intentionally not production authentication.

Headers preserved for demo mode:

- `x-captureos-tenant`
- `x-captureos-user`

## Production Auth Path

The API supports JWT/JWKS validation through `src/auth.py` and Terraform variables:

- `auth_required`
- `jwt_issuer`
- `jwt_audience`
- `jwt_jwks_url`
- `enable_api_gateway_jwt_authorizer`
- tenant and role claim names

Both HTTP handlers accept API Gateway JWT authorizer claims or verify a bearer token against JWKS. Tenant and email are required for JWT identity. The private API Lambda has no general internet egress, so use the gateway authorizer for an external issuer. FastAPI checks active membership in PostgreSQL and scopes the directory to the authenticated tenant. The proposal worker checks tenant claims against DynamoDB jobs but does not query current database membership.

Keep public demo storage separate from private accounts. The public site has no configured identity provider. Demo headers are not an access boundary.

For a separate private stack, set both enforcement flags above, provision tenant memberships and configure an OAuth public client with authorization code + PKCE. Register the exact frontend URL without query or fragment. The issuer must support token endpoint CORS and issue an API access token containing the configured audience, tenant and email claims. In that deployment's `frontend/config.js`, point the API base at the protected stack and set `window.PURSUITDESK_LOGIN` with `clientId`, `authorizationEndpoint`, `tokenEndpoint` (same issuer origin), and `scope`. Allow only that issuer origin and the private API in the deployment's CSP connect-src. Never include a client secret.

The browser checks enforcement before sign-in, stores only the temporary PKCE transaction in session storage, and keeps the bearer token in memory. Ending the local session does not end the provider's SSO session. Verify sign-in, expiry, revocation, membership removal and role checks against the real provider before accepting client data. The shared intake route cannot provision tenants in JWT mode.

## Network Boundaries

- RDS PostgreSQL is not publicly accessible.
- RDS accepts PostgreSQL only from the Lambda security group.
- VPC-attached API/upsert functions can reach RDS.
- Public ingestion fetchers run outside the VPC for managed Lambda internet egress and invoke private upsert functions.
- No NAT Gateway is provisioned.

## Secrets

Secrets are passed by ARN and read from AWS Secrets Manager when configured:

- SAM.gov API key
- Stripe API key
- Stripe webhook secret

Do not commit `.tfvars`, Terraform state, `.env`, API keys, generated PDFs, or downloaded customer material.

## IAM Approach

The shared Lambda runtime role has scoped permissions for:

- CloudWatch logs through AWS managed Lambda logging policies.
- Invoking in-stack upsert and proposal-writer Lambda functions.
- Reading/writing the DynamoDB Proposal Writer jobs table.
- Reading only configured Secrets Manager ARNs.
- Invoking Bedrock models.

This is appropriate for a demo stack, but a production rollout should split roles by function family for smaller blast radius.

## Audit And Compliance

Workflow mutations are recorded in database audit-style tables, and the UI exposes compliance/control posture. This is not a formal compliance certification.
