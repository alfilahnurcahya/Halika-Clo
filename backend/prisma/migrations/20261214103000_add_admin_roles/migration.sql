-- Existing admin accounts remain least-privileged until an authorized
-- operator explicitly bootstraps the first Owner.
CREATE TYPE "AdminRole" AS ENUM ('OWNER', 'ADMIN');

ALTER TABLE "AdminUser"
ADD COLUMN "role" "AdminRole" NOT NULL DEFAULT 'ADMIN';
