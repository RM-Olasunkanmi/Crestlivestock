-- The public health route checks migration currency through the same least-privilege role as the
-- application. Migration metadata contains no tenant data and remains write-protected.
GRANT SELECT ON schema_migrations TO crest_app;
