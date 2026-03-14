#!/usr/bin/env sh
set -eu

rootDir="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
certsDir="$rootDir/certs"
backendDir="$certsDir/backend"
frontendDir="$certsDir/frontend"
envFile="$rootDir/.env"

existingPassword=""
if [ -f "$envFile" ]; then
  existingPassword="$(grep '^SERVER_SSL_KEY_STORE_PASSWORD=' "$envFile" | sed 's/^SERVER_SSL_KEY_STORE_PASSWORD=//' || true)"
fi

password="${CERT_PASSWORD:-${existingPassword:-changeit}}"

mkdir -p "$backendDir" "$frontendDir"

openssl req -x509 -nodes -newkey rsa:2048 \
  -keyout "$backendDir/backend.key" \
  -out "$backendDir/backend.crt" \
  -days 825 \
  -subj "/C=PL/ST=Swietokrzyskie/L=Kielce/O=LadyBug/OU=Simulation/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

openssl pkcs12 -export \
  -inkey "$backendDir/backend.key" \
  -in "$backendDir/backend.crt" \
  -out "$backendDir/keystore.p12" \
  -name ladybug-backend \
  -password pass:"$password"

openssl req -x509 -nodes -newkey rsa:2048 \
  -keyout "$frontendDir/frontend.key" \
  -out "$frontendDir/frontend.crt" \
  -days 825 \
  -subj "/C=PL/ST=Swietokrzyskie/L=Kielce/O=LadyBug/OU=Simulation/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

cat > "$envFile" <<EOF
SERVER_PORT=8443
SERVER_SSL_ENABLED=true
SERVER_SSL_KEY_STORE=file:/certs/backend/keystore.p12
SERVER_SSL_KEY_STORE_PASSWORD=$password
SERVER_SSL_KEY_ALIAS=ladybug-backend
CORS_ALLOWED_ORIGINS=https://localhost,http://localhost:4200
BACKEND_HTTPS_PORT=8443
FRONTEND_HTTPS_PORT=443
COMPOSE_PROJECT_NAME=ladybug-shop-simulation
EOF

echo "Initialization completed"
echo "Environment file: $envFile"
echo "Certificates directory: $certsDir"
