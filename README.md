# DCEMS — Data Center Environmental Monitoring System

[![Backend](https://img.shields.io/badge/backend-.NET%2010-512BD4.svg)](https://dotnet.microsoft.com/)
[![Frontend](https://img.shields.io/badge/frontend-React%2019%20%2B%20TypeScript-61DAFB.svg)](https://react.dev/)
[![Database](https://img.shields.io/badge/database-PostgreSQL-336791.svg)](https://www.postgresql.org/)
[![Realtime](https://img.shields.io/badge/realtime-SignalR-0078D4.svg)](https://learn.microsoft.com/aspnet/core/signalr/introduction)

> **Data Center Environmental Monitoring System (DCEMS)** — Real-time temperature and humidity monitoring for data center rooms via USB-Serial sensors, featuring live SignalR updates, threshold alerting with SMTP email notifications, monthly printable reports, and administrative data maintenance tools.

---

## Table of Contents

- [Overview](#overview)
- [Implemented Features](#implemented-features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Serial Protocol & Data Parsing](#serial-protocol--data-parsing)
- [API & SignalR Endpoints](#api--signalr-endpoints)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Documentation](#documentation)

---

## Overview

DCEMS consists of three coordinated components:

1. **`DCEMS.Worker`** — A .NET 10 background worker service that reads data from the active USB-Serial COM port, parses temperature and humidity readings, persists them to PostgreSQL, evaluates alert thresholds, dispatches SMTP alert emails, and broadcasts live updates and available COM ports to `DCEMS.Api` via SignalR.
2. **`DCEMS.Api`** — An ASP.NET Core (.NET 10) Web API and SignalR hub (`/sensorHub`) serving sensor data, historical readings, alert logs, device/email/report configuration, monthly reports, and admin data maintenance endpoints.
3. **`DCEMS-Frontend`** — A React 19 + TypeScript + Vite SPA styled with Tailwind CSS v4, providing a live monitoring dashboard, sensor management, alert logs, printable monthly reports, admin data maintenance, and system settings.

---

## Implemented Features

| Area | Route / Component | Capabilities |
|---|---|---|
| **Live Dashboard** | `/` (`Dashboard.tsx`) | Real-time temperature & humidity readings, live charts (Recharts), SignalR connection status, and urgent alert count |
| **Sensor Management** | `/sensors` (`SensorManagement.tsx`) | Create, edit, and delete sensors; configure per-sensor temperature & humidity thresholds; view historical readings |
| **Alert Logs** | `/alerts` (`AlertLogs.tsx`) | View `WARNING` and `CRITICAL` temperature/humidity threshold alerts with real-time toast notifications via SignalR |
| **Monthly Reports** | `/reports` (`Reports.tsx`, `ReportDocument.tsx`) | Generate monthly environmental reports with summary statistics (min/max/avg), timezone offset (default UTC+8 / WITA), customizable header/logo/signatories, and print-ready layout |
| **Admin Data Maintenance** | `/admin` (`AdminDataMaintenance.tsx`) | Monthly data audit, clone-day readings, repair threshold breaches, and inline editing of individual `SensorReading` records |
| **System Settings** | `/settings` (`ConfigSettings.tsx`) | Configure active serial port (`DeviceConfig` with live COM port discovery), SMTP email settings & recipients, and report document settings |

### Email Alerting Behavior
- Threshold breaches (`TEMPERATURE` and `HUMIDITY`) are evaluated by `DCEMS.Worker` and logged to `AlertLogs`.
- Email notifications are sent via **SMTP** (`SmtpEmailNotificationService` using `System.Net.Mail`), governed by `AlertNotificationPolicy` (configurable cooldown in minutes, `NotifyOnWarning`, `NotifyOnCritical`, and active `EmailRecipients`).

---

## Technology Stack

### Backend (`backend/`)
- **Runtime:** .NET 10 (`net10.0`)
- **Web API & Realtime:** ASP.NET Core Web API, SignalR Hub (`/sensorHub`), OpenAPI (`Microsoft.AspNetCore.OpenApi`)
- **Background Worker:** .NET Worker Service (`BackgroundService`), `System.IO.Ports`, `Microsoft.AspNetCore.SignalR.Client`
- **Database & ORM:** PostgreSQL with Entity Framework Core 9 (`Npgsql.EntityFrameworkCore.PostgreSQL`)

### Frontend (`DCEMS-Frontend/`)
- **Framework:** React 19 (`react` ^19.3.1) + TypeScript
- **Build Tool:** Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Charts & Icons:** Recharts, Lucide React
- **Realtime Client:** `@microsoft/signalr`
- **Linter:** `oxlint`

---

## Project Structure

```text
monitoringsuhu/
├── backend/
│   ├── DCEMS_Backend.slnx              # .NET solution file
│   ├── DCEMS.Api/                      # ASP.NET Core Web API & SignalR Hub
│   │   ├── Controllers/
│   │   │   ├── AdminDataController.cs  # /api/admin/data (audit, clone-day, repair, edit)
│   │   │   ├── ConfigController.cs     # /api/config (DeviceConfig & live COM ports)
│   │   │   ├── EmailController.cs      # /api/email (SMTP settings, test email, recipients)
│   │   │   ├── ReportController.cs     # /api/report (report settings & monthly report)
│   │   │   └── SensorController.cs     # /api/sensor (sensors, history, alerts)
│   │   ├── Hubs/
│   │   │   └── SensorHub.cs            # SignalR hub (/sensorHub)
│   │   ├── Migrations/                 # EF Core PostgreSQL migrations
│   │   ├── Services/
│   │   │   └── SerialPortRegistry.cs   # Tracks worker-reported COM ports
│   │   └── Program.cs
│   ├── DCEMS.Shared/                   # Shared DbContext, Entities, and Services
│   │   ├── Entities/
│   │   │   ├── DeviceConfig.cs
│   │   │   ├── EmailModels.cs          # EmailSettings, EmailRecipient
│   │   │   ├── Models.cs               # Sensor, SensorReading, AlertLog
│   │   │   └── ReportSettings.cs
│   │   ├── Services/
│   │   │   ├── AlertNotificationPolicy.cs
│   │   │   ├── IEmailNotificationService.cs
│   │   │   ├── SensorDataMaintenanceEngine.cs
│   │   │   └── SmtpEmailNotificationService.cs
│   │   └── ApplicationDbContext.cs
│   └── DCEMS.Worker/                   # Serial port ingestion & alert worker
│       ├── Program.cs
│       └── Worker.cs
├── DCEMS-Frontend/                     # React + TypeScript + Vite SPA
│   ├── src/
│   │   ├── components/                 # Layout, report, and settings components
│   │   ├── context/                    # ToastContext
│   │   ├── pages/                      # Dashboard, SensorManagement, AlertLogs, Reports, AdminDataMaintenance, ConfigSettings
│   │   ├── services/                   # REST API & SignalR client services
│   │   ├── types/
│   │   └── App.tsx
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── Microsoft_Graph_Integration.md  # Reference note (current impl uses SMTP)
│   └── UI_UX_Wireframes/
│       └── Wireframes.md
├── .env
├── .env.production
└── README.md
```

---

## Serial Protocol & Data Parsing

`DCEMS.Worker` polls the active `DeviceConfig` from PostgreSQL (port name, baud rate, data bits, parity, stop bits) and supports the following incoming serial formats in `Worker.ParseSensorData`:

1. **Framed protocol (default hardware format):**
   ```text
   *A21.50#*B58.32#
   ```
   (`*A<temperature>#` and `*B<humidity>#`, buffered across partial reads)
2. **JSON:** `{"temperature": 24.5, "humidity": 52.0}` or `{"temp": 24.5, "hum": 52.0}`
3. **Labeled text:** `Temp: 25.5, Hum: 48.2`, `Suhu: 25.5, Kelembapan: 48.2`, or `T:25.5 H:48.2`
4. **CSV:** `25.5,48.2` or `25.5;48.2`
5. **Plain temperature value:** `25.5` or `25.5°C`

If no `Sensor` record matches the active `PortName`, `DCEMS.Worker` automatically creates a default sensor entry (`TempThreshold: 27.0`, `HumidityThreshold: 60.0`) so incoming readings are persisted immediately.

---

## API & SignalR Endpoints

### REST API (`http://localhost:5028/api`)
- **Sensors:** `GET /api/sensor`, `POST /api/sensor`, `PUT /api/sensor/{id}`, `DELETE /api/sensor/{id}`, `GET /api/sensor/{id}/history`, `GET /api/sensor/alerts`
- **Device Config:** `GET /api/config`, `GET /api/config/ports`, `POST /api/config/select-port`, `POST /api/config`, `PUT /api/config/{id}`
- **Email:** `GET /api/email/settings`, `PUT /api/email/settings`, `POST /api/email/test`, `GET /api/email/recipients`, `POST /api/email/recipients`, `PUT /api/email/recipients/{id}`, `DELETE /api/email/recipients/{id}`
- **Reports:** `GET /api/report/settings`, `PUT /api/report/settings`, `GET /api/report/monthly`
- **Admin Data:** `GET /api/admin/data/audit`, `POST /api/admin/data/clone-day`, `POST /api/admin/data/repair-threshold`, `PUT /api/admin/data/readings/{id}`

### SignalR Hub (`http://localhost:5028/sensorHub`)
- `ReceiveSensorData` — Broadcasts live `{ sensorId, portName, deviceName, temperature, humidity, timestamp, message }`
- `ReceiveAlert` — Broadcasts newly triggered `AlertLog` payloads
- `ReceiveAvailablePorts` — Broadcasts COM ports reported by `DCEMS.Worker`

---

## Getting Started

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js 18+](https://nodejs.org/)
- [PostgreSQL](https://www.postgresql.org/)

### 1. Database Setup

Ensure PostgreSQL is running and matches the connection string in `backend/DCEMS.Api/appsettings.json` and `backend/DCEMS.Worker/appsettings.json`:

```text
Host=localhost;Database=drc_db;Username=postgres;Password=postgres
```

Apply Entity Framework Core migrations:

```bash
dotnet ef database update --project backend/DCEMS.Api
```

### 2. Run Backend API

```bash
dotnet run --project backend/DCEMS.Api
```

Default URLs (from `launchSettings.json`): `http://localhost:5028` (HTTP) / `https://localhost:7165;http://localhost:5028` (HTTPS profile).

### 3. Run Serial Worker Service

In a separate terminal:

```bash
dotnet run --project backend/DCEMS.Worker
```

The worker connects to `http://localhost:5028/sensorHub` by default (`ApiSettings:HubUrl` in `backend/DCEMS.Worker/appsettings.json`).

### 4. Run Frontend

```bash
cd DCEMS-Frontend
npm install
npm run dev
```

Vite serves the app at `http://localhost:5173`.

#### Useful Frontend Scripts
- `npm run build` — Type-check (`tsc -b`) and build production bundle
- `npm run lint` — Run `oxlint`
- `npm run preview` — Preview production build locally

---

## Configuration

### Backend (`appsettings.json`)
- **`DCEMS.Api/appsettings.json`:**
  - `ConnectionStrings:DefaultConnection` — PostgreSQL connection string
  - `Cors:AllowedOrigins` — Defaults to `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`
- **`DCEMS.Worker/appsettings.json`:**
  - `ConnectionStrings:DefaultConnection` — PostgreSQL connection string
  - `ApiSettings:HubUrl` — SignalR hub URL (`http://localhost:5028/sensorHub`)

### Frontend (`DCEMS-Frontend/.env.example`)
Create `DCEMS-Frontend/.env` if overriding the default backend URL:

```env
VITE_API_BASE_URL=http://localhost:5028/api
VITE_API_URL=http://localhost:5028
```

---

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture notes
- [docs/UI_UX_Wireframes/Wireframes.md](docs/UI_UX_Wireframes/Wireframes.md) — UI/UX wireframes
- [docs/Microsoft_Graph_Integration.md](docs/Microsoft_Graph_Integration.md) — Graph API integration reference (current email implementation uses SMTP in `SmtpEmailNotificationService`)
