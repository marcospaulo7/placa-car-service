# Local development

Node 22, npm. Run npm install and npm run dev -- -p 3001 for backend. Frontend: npm install and npm run dev. Mock consultations are disabled unless ENABLE_MOCK_PROVIDER=true and NODE_ENV is not production. No live provider or payment is enabled. Initial SQL is not yet wired to a migration runner. Generate and commit lockfiles before CI.
