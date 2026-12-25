#!/bin/bash
# The visit book of the website, on the library's server. Run there, as root, with visits.sql and visits.py in the same folder. In this order:
#   bash server_visits.sh prepare        makes the database "visits" (apart from the books) and starts the program. Nothing can be reached from outside.
#   bash server_visits.sh password       makes a new password for the review page, prints it ONCE, and signs every device out
#   bash server_visits.sh open           the address <the library's door>/visits/, for the website only (it needs the website's key)
#   bash server_visits.sh look           is it running, how big is it, what were the last calls (never a question)
#   bash server_visits.sh close          takes the address away again. The website goes on as before and keeps nothing more
# "prepare" can be run again at any time, with newer files too: what is stored stays.
# The nightly backup must hold the database "visits" too.
# To take everything away:  bash server_visits.sh close; systemctl disable --now website-visits;
#   rm -r /opt/website-visits /etc/website-visits /etc/systemd/system/website-visits.service; userdel website_visits;
#   and in psql:  drop database visits;  drop role website_visits, visits_owner;      (this deletes every stored visit and answer)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); door=/etc/nginx/library-door.d
psql=(sudo -u postgres psql -X -q -A -t -v ON_ERROR_STOP=1)
cd /

prepare() {
  [ -s /etc/library-door/key.sha256 ] || { echo "the library's door is not here: its key is needed"; exit 1; }
  id website_visits >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin website_visits
  [ "$("${psql[@]}" -c "select count(*) from pg_database where datname = 'visits'")" = 1 ] || "${psql[@]}" -c "create database visits template template0 encoding 'UTF8'"
  "${psql[@]}" --single-transaction -d visits < "$here/visits.sql"
  # it must not reach the books, nor its own tables
  [ "$("${psql[@]}" -d library -c "select count(*) from pg_namespace n where nspname not in ('public', 'pg_catalog', 'information_schema') and nspname !~ '^pg_' and has_schema_privilege('website_visits', n.oid, 'usage')")" = 0 ] \
    || { echo "website_visits may look into the library: stop"; exit 1; }
  [ "$("${psql[@]}" -d visits -c "select count(*) from pg_class c where relnamespace = 'visits'::regnamespace and relkind = 'r' and has_table_privilege('website_visits', c.oid, 'select, insert, update, delete, truncate')")" = 0 ] \
    || { echo "website_visits may read a table: stop"; exit 1; }

  install -d -m 755 /opt/website-visits; install -m 644 "$here/visits.py" /opt/website-visits/
  install -d -m 750 -g website_visits /etc/website-visits
  cat > /etc/systemd/system/website-visits.service <<'UNIT'
[Unit]
Description=Visit book of the website (visits, questions, answers; not the library)
After=postgresql.service

[Service]
User=website_visits
ExecStart=/usr/bin/python3 -I /opt/website-visits/visits.py
LoadCredential=key.sha256:/etc/library-door/key.sha256
RuntimeDirectory=website-visits
RuntimeDirectoryMode=0700
RuntimeDirectoryPreserve=yes
Restart=always
RestartSec=3
# the library's searches always go first
Nice=10
CPUWeight=20
MemoryMax=500M
TasksMax=100
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_UNIX AF_INET
IPAddressDeny=any
IPAddressAllow=localhost
CapabilityBoundingSet=
SystemCallFilter=@system-service

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload; systemctl enable -q website-visits; systemctl restart website-visits
  sleep 1; python3 -I -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8772/health', timeout=5).read().decode())"
}

password() {
  (umask 027; python3 -I /opt/website-visits/visits.py new-password)
  chgrp website_visits /etc/website-visits/password; chmod 640 /etc/website-visits/password
  "${psql[@]}" -d visits -c "select visits.sign_out('{}')" >/dev/null
}

open() {
  # the address of the door is read from the server's own settings
  local path; path=$(sed -n 's#^location \(/[^ ]*/\) {$#\1#p' $door/door.conf | head -1)
  [ -n "$path" ] || { echo "the library's door is not open: run its own script first"; exit 1; }
  # A limit of its own: many visits must never use up what the searches may ask.
  echo 'limit_req_zone $binary_remote_addr zone=visits:2m rate=30r/s;' > /etc/nginx/conf.d/website-visits.conf
  cat > $door/visits.conf <<NGINX
# The visit book, in front of 127.0.0.1:8772. Take this file away to close it.
location ${path}visits/ {
  limit_req zone=visits burst=200 nodelay; limit_req_status 429;
  client_max_body_size 4m; client_body_buffer_size 4m;      # an answer never touches the disk here
  proxy_pass http://127.0.0.1:8772/; proxy_http_version 1.1; proxy_set_header Connection ""; proxy_read_timeout 30s; proxy_redirect off;
  gzip on; gzip_types application/json; gzip_proxied any;
}
NGINX
  nginx -t -q || { echo "nginx does not like it: the old settings stay"; rm -f $door/visits.conf /etc/nginx/conf.d/website-visits.conf; exit 1; }
  systemctl reload nginx
}

look() {
  systemctl is-active website-visits || true
  "${psql[@]}" -d visits -c "select format('%s; %s visits, %s questions, %s answers, %s passages', pg_size_pretty(pg_database_size('visits')),
    (select count(*) from visits.visit), (select count(*) from visits.question), (select count(*) from visits.answer), (select count(*) from visits.piece))"
  journalctl -u website-visits -o short --no-pager -n 15
}

close() { rm -f $door/visits.conf /etc/nginx/conf.d/website-visits.conf; nginx -t -q && systemctl reload nginx; }

case "${1:-}" in
  password) password;;
  prepare|open|look|close) "$1"; echo "done: $1";;
  *) sed -n 2,14p "$0"; exit 2;;
esac
