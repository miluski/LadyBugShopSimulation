# Copilot Instructions – LadyBug Shop Simulation

## Project Overview
Discrete-event simulation (DES) of a LadyBug grocery store queue system.
Backend: Spring Boot 3 · Frontend: Angular 21 · Communication: REST + STOMP/WebSocket.

## Strict Coding Rules

### General
- No code comments of any kind (no `//`, no `/* */`, no JavaDoc, no `#` in Python)
- One class / enum / interface / type per file — no inner types except records
- Maximum **20 lines per method** — extract helper methods instead of going over
- SOLID principles: Single Responsibility, Open/Closed, Liskov, Interface Segregation, Dependency Inversion
- Dependency injection everywhere — never use `new` for Spring beans
- No Polish identifiers (variables, methods, classes, fields, packages)
  - Polish text is allowed **only** in `String` values, UI labels, `@polishLabel` / display fields

### Java / Spring Boot
- Package structure: **feature-based** under `pl.ladybug.simulation`
  - `api` · `checkout` · `customer` · `disruption` · `engine` · `replay` · `settings` · `snapshot` · `config`
- All enums must use `@Getter` and `@AllArgsConstructor` from Lombok — no manual constructors or getters in enums
- `private static final` fields must use `camelCase` naming — `ALL_CAPS` / `SCREAMING_SNAKE_CASE` is **forbidden**
- Use Lombok: `@Data`, `@Builder`, `@RequiredArgsConstructor`, `@Value` (immutable records)
- Bean name: `ladybugApplication`

### TypeScript / Angular
- Feature-based folder structure under `src/app/features/` and `src/app/core/`
- Each feature folder exposes a **barrel** `index.ts` — always import from the barrel, never from deep paths
- `tsconfig.json` path aliases: `@core/*`, `@features/*`
- Naming: `kebab-case` files, `PascalCase` classes, `camelCase` methods/properties
- No Polish identifiers in `.ts` files; Polish text only in `.html` templates and as string literals

## Architecture

```
backend/
└── pl.ladybug.simulation/
    ├── api/            ← SimulationController
    ├── checkout/       ← CheckoutLane, CheckoutType (enum), LaneStatus (enum)
    ├── customer/       ← Customer, CustomerAnimationState
    ├── disruption/     ← DisruptionType (enum)
    ├── engine/         ← SimulationEngine, SimulationEvent, SimulationResult,
    │                      LaneStats, Distributions, EventType (enum)
    ├── replay/         ← ReplayService, ReplayExporter
    ├── settings/       ← SimulationSettings
    ├── snapshot/       ← StateSnapshot, LaneSnapshot, EventLogEntry
    └── config/         ← WebSocketConfig, CorsConfig, AsyncConfig

frontend/
└── src/app/
    ├── core/
    │   ├── models/     ← *.model.ts  +  index.ts barrel
    │   └── services/   ← *.service.ts + index.ts barrel
    └── features/simulation/
        ├── components/
        │   ├── animated-store/   ← canvas/CSS animated store floor
        │   ├── controls/         ← simulation config + start/stop
        │   ├── event-log/        ← scrolling event feed
        │   └── statistics/       ← charts + KPI cards
        └── simulation.module.ts
```

## Animation Contract
- The backend serialises every `StateSnapshot` (including `customerPositions: List<CustomerAnimationState>`) into a JSON replay file accessible at `GET /api/simulation/replay`.
- The frontend `ReplayPlayerService` downloads the file, steps through snapshots at `replaySpeedFactor×` and drives the `AnimatedStoreComponent`.
- `AnimatedStoreComponent` renders customers as CSS-animated elements whose `(x, y)` are derived from lane index + queue position.
- When assets (sprite sheets) are added, replace the emoji placeholder in `animated-store.component.scss`. The coordinate maths stays unchanged.

## Disruption Types (display-only Polish labels)
| Enum constant            | Polish label                                                       | Min (min) | Max (min) | Self-service only |
|--------------------------|--------------------------------------------------------------------|-----------|-----------|---------|
| REGISTER_FAILURE         | Awaria kasy                                                        | 8         | 15        | no      |
| SCAN_FAILURE             | Brak możliwości zeskanowania towaru                                  | 1         | 3         | yes     |
| ALCOHOL_APPROVAL         | Blokada – zatwierdzenie zakupu alkoholu/energetyka                  | 1         | 4         | yes     |
| BREAD_CODE_INQUIRY       | Zapytanie o kod produktu (pieczywo)                                | 1         | 3         | yes     |
| NO_CHANGE                | Brak reszty do wydania                                             | 2         | 6         | no      |
| TERMINAL_FAILURE         | Niedziałający terminal płatniczy                                     | 5         | 12        | no      |
| PRICE_CHECK              | Sprawdzenie ceny towaru                                            | 1         | 4         | yes     |
| EMPLOYEE_ASSISTANCE      | Konieczna pomoc pracownika                                         | 2         | 5         | yes     |
| CARD_DECLINED            | Odmowa autoryzacji karty                                           | 1         | 4         | no      |
| COUPON_ISSUE             | Problem z kuponem/bonetem rabatowym                                | 1         | 2         | yes     |
| WEIGHT_DISCREPANCY       | Niezgodność wagi towaru na wadze                                    | 1         | 4         | yes     |
| AGE_VERIFICATION_TOBACCO | Weryfikacja wieku przy zakupie tytoniu                             | 1         | 3         | yes     |
| SECURITY_TAG             | Nieusunięty znacznik ochronny EAS                                   | 2         | 5         | no      |
| ITEM_NOT_IN_SYSTEM       | Brak produktu w systemie kasowym                                   | 1         | 4         | no      |
| PRINTER_JAM              | Zacięcie drukarki paragonów                                         | 2         | 7         | no      |
| LOYALTY_CARD_ERROR       | Błąd karty lojalnościowej / aplikacji Moja Biedronka               | 1         | 2         | yes     |
