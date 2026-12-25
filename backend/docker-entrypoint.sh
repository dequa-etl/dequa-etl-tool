#!/bin/sh
set -e

# Ensure the bind-mounted /app/test_files volume is writable by the runtime
# user. The host directory is mounted with the developer's uid, so ownership
# must be fixed before dropping privileges. 0770 keeps the volume group-writable
# without opening it up to every process on the host.
mkdir -p /app/test_files
chown -R dequa:dequa /app/test_files
chmod -R 0770 /app/test_files

# Drop privileges to the non-root runtime user and run the CMD.
if command -v gosu >/dev/null 2>&1; then
    exec gosu dequa:dequa "$@"
elif command -v su-exec >/dev/null 2>&1; then
    exec su-exec dequa:dequa "$@"
fi

# gosu is installed by the Dockerfile — reaching this branch means the image
# was built/run in an unexpected way. Refuse to run as root instead of silently
# executing the server with root privileges.
echo "FATAL: Neither gosu nor su-exec is available; refusing to run the backend as root." >&2
exit 1
