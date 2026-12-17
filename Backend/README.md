# PatentFind Backend

## Environment Variables

Copy this to `backend/.env` and fill in the values:

```
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/patentfind
JWT_ACCESS_SECRET=your-super-secret-access-jwt-key-change-in-production
JWT_REFRESH_SECRET=your-super-secret-refresh-jwt-key-change-in-production
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://localhost:5000

# SMTP (optional in dev — emails will log to console)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SMTP_FROM=noreply@patentfind.com

# Admin bootstrap
ADMIN_BOOTSTRAP_SECRET=your-bootstrap-secret
ADMIN_EMAIL=admin@patentfind.com
```

## Setup

```bash
cd backend
npm install
```

## Development

```bash
npm run dev
```

## Create First Admin

```bash
ADMIN_BOOTSTRAP_SECRET=your-secret ADMIN_EMAIL=admin@example.com npm run bootstrap-admin -- your-secret AdminPass@123
```

## Build & Production

```bash
npm run build
npm start
```

## API Endpoints

### Auth (`/api/auth`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/register` | Register (STUDENT, RESEARCHER, ATTORNEY) |
| POST | `/login` | Login |
| POST | `/logout` | Logout |
| POST | `/refresh` | Refresh access token |
| GET | `/verify-email?token=` | Verify email |
| POST | `/resend-verification` | Resend verification email |
| POST | `/forgot-password` | Request password reset |
| POST | `/reset-password` | Reset password |
| GET | `/me` | Get current user (auth required) |

### Admin (`/api/admin`) — ADMIN role required
| Method | Path | Description |
|--------|------|-------------|
| GET | `/stats` | Platform statistics |
| GET | `/users` | List users (paginated, filterable) |
| GET | `/users/:id` | Get user by ID |
| PATCH | `/users/:id/status` | Update user status |
