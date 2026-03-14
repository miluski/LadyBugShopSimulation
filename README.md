# LadyBug Shop Simulation

LadyBug Shop Simulation is a discrete-event simulation (DES) of checkout queues in a grocery store. It models customer arrivals, lane assignment, disruptions, service times, and end-of-day behavior.

The UI supports a two-stage workflow:

1. Run simulation on the backend.
2. Replay exported snapshots in the frontend with animation controls.

## Technology stack

- Backend: Java 21, Spring Boot 3, Maven
- Frontend: Angular 21, TypeScript, SCSS
- Communication: REST API (simulation lifecycle + replay download)
- Runtime: Docker Compose, Nginx reverse proxy, HTTPS (self-signed certs)

## High-level architecture

- Backend computes simulation and stores snapshots as replay JSON.
- Frontend polls live snapshots while simulation is computing.
- After completion, frontend downloads replay from backend and plays animation locally.

Key endpoints:

- Live preview: `/api/simulation/live`
- Replay file: `/api/simulation/replay`
- Final metrics: `/api/simulation/result`

## Repository structure

```text
.
├── backend/              # Spring Boot simulation engine, API, replay export
├── frontend/             # Angular app (controls, animated store, event log, statistics)
├── certs/                # Generated TLS certificates (created by init script)
├── scripts/init.sh       # Generates certs + .env for Docker HTTPS setup
├── compose.yaml          # Full stack definition (frontend + backend)
└── README.md
```

## Prerequisites

### Docker mode (recommended)

- Docker
- Docker Compose
- OpenSSL in shell

### Local development mode (without Docker)

- Java 21
- Maven 3.9+
- Node.js 20+
- npm 10+

## Quick start (Docker + HTTPS)

1. Generate certificates and `.env`:

```sh
chmod +x ./scripts/init.sh
./scripts/init.sh
```

2. Build and start the stack:

```sh
docker compose up --build
```

3. Open:

- Frontend: `https://localhost`
- Backend health/status check: `https://localhost:8443/api/simulation/status`

Your browser will show a warning for self-signed certificates. Accept it once for local use.

## How to run locally (without Docker)

### Start backend

```sh
cd backend
SERVER_SSL_ENABLED=false SERVER_PORT=8080 mvn spring-boot:run
```

Backend URL: `http://localhost:8080`

### Start frontend

```sh
cd frontend
npm ci
npm start
```

Frontend URL: `http://localhost:4200`

In this mode, frontend calls backend at `http://localhost:8080`. In Docker mode, frontend uses same-origin `/api` through Nginx.

## Useful commands

### Frontend

```sh
cd frontend
npm ci
npm start
npm run build
```

### Backend

```sh
cd backend
mvn spring-boot:run
mvn -DskipTests compile
mvn test
```

### Docker

```sh
docker compose up --build
docker compose down
docker compose ps
docker compose logs -f
```

## API overview

Base path: `/api/simulation`

- `POST /start` — start simulation with settings
- `POST /stop` — request stop
- `GET /status` — running/completed status
- `GET /live` — latest live snapshot (during compute phase)
- `GET /result` — final statistics payload
- `GET /replay` — replay JSON export

## Certificates and environment

The init script creates:

- `certs/backend/backend.key`
- `certs/backend/backend.crt`
- `certs/backend/keystore.p12`
- `certs/frontend/frontend.key`
- `certs/frontend/frontend.crt`
- `.env`

Default keystore password is `changeit`.

To override password:

```sh
CERT_PASSWORD=my-secret ./scripts/init.sh
```

## Troubleshooting

- Missing cert files:
  - Re-run `./scripts/init.sh`.
- Permission denied for init script:
  - Run `chmod +x ./scripts/init.sh`.
- OpenSSL not installed:
  - Install OpenSSL and run init again.
- Frontend cannot reach backend in Docker:
  - Check `docker compose ps` and `docker compose logs -f`.
- Backend TLS startup errors:
  - Verify `.env` values match generated cert/keystore files.

## Notes

- This project is intended for simulation/education use.
- Replay speed and animation behavior are controlled in the frontend dashboard.
- Some Angular build budget warnings may appear in production builds; they do not block startup unless they hit error thresholds.
