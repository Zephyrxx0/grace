# Evidence index

These captures were taken from the local browser app at `http://localhost:3000`
on 20 December 2026. They are UI/build evidence only, **not** screenshots of a
deployed AWS environment or proof that the end-to-end workflow passed in AWS.
The fixture visible on the coordinator board was already in a mixed state when
captured (approved plan, one claimed bundle, and a stale-plan notice).

| Artifact | What it shows | Scope |
|---|---|---|
| `signin-local.png` | Persona selection and the synthetic-demo notice | Local UI |
| `coordinator-board-local.png` | Supply totals, collection points, shelter needs, proposal, bundles, activity | Local UI; mixed fixture state |

Still required before claiming deployed workflow evidence: deploy and seed the
stack, verify the full flow against the deployed URL, and capture the requested
AWS-backed screenshots/logs with secrets and account identifiers redacted.

The coordinator Lambda role in `infra/template.yaml` now includes
`dynamodb:TransactWriteItems`, required by the API's DynamoDB transactions.
