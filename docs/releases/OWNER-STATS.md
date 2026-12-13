# Private owner dashboard

The December 13 request authorizes the owner-only Pages Function at /owner/stats. Public marketing files are unchanged. The sign-in form submits credentials directly to Firstmate Auth. The server validates the session against Firstmate and checks the verified email and immutable user ID on every request. The secure HTTP-only session cookie expires after 30 minutes. Additional verified MFA factors fail closed until the dashboard supports step-up verification. Alternate hostnames deny access. Responses disable caching.

Firstmate aggregates are read over the FIRSTMATE_COUNTS Hyperdrive binding with database caching disabled and TLS identity verification against the Supabase root CA. The dedicated login reads owner_metrics.firstmate_users. The schema is outside the public Data API. The live Outvision catalog supplies its published course total. Missing integrations and course publication dates stay unavailable.

Roll back by restoring Pages deployment 3a0ad7ae-dbab-4d89-b93d-de3804ff0869 and disabling the dedicated database login. Keep these source changes with the main repository before the next Git-based deployment.
