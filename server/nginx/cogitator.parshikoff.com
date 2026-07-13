server {
    listen 443 ssl http2;
    ssl_certificate /etc/letsencrypt/live/cogitator.parshikoff.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/cogitator.parshikoff.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
    ssl_ecdh_curve secp521r1:secp384r1;

    root /opt/cbt-cogitator/dist;
    index index.html;
    server_name cogitator.parshikoff.com;
    merge_slashes off;

    client_max_body_size 20M;

    proxy_read_timeout 600;

    location /.well-known/acme-challenge {
       try_files $uri $uri/ =404;
       auth_basic off;
    }

    error_page 404 =444 /__error_444;

    location = /__error_444 {
        internal;
        return 444;
    }

    location = /robots.txt {
        return 200 "User-agent: *\nDisallow: /\n";
        add_header Content-Type text/plain;
        auth_basic off;
    }

    location = /health {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        auth_basic off;
    }

    auth_basic "Restricted";
    auth_basic_user_file /etc/nginx/.htpasswd;

    # Static frontend — serve built files directly via Nginx
    location / {
        try_files $uri $uri/ /index.html;
    }

    # AI proxy — route to Node.js backend
    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}
