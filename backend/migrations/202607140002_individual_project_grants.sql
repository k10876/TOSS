ALTER TABLE project_roles
    DROP CONSTRAINT project_roles_pkey,
    ADD PRIMARY KEY (project_id, user_id, source);
