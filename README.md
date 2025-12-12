# Commands
```

```



# SONOMED Education Management System - Backend API

A robust REST API backend for managing medical education (sonography/ultrasound courses) for MBBS doctors.

## 🏗️ Architecture Overview

- **Multi-portal system**: Student, Teacher, Accounts, Admin portals
- **Role-based access control**: Students, Teachers, Accounts Staff, Branch Admins, Super Admins
- **Secure authentication**: 
  - Students: Google OAuth only
  - Staff: Email/Password + Mandatory 2FA (TOTP)

## 🛠️ Tech Stack

| Component | Technology |
|-----------|------------|
| Runtime | Node.js (>=18.0.0) |
| Framework | Express.js |
| Database | MongoDB |
| Caching/Sessions | Redis |
| File Storage | MinIO (S3-compatible) |
| Email | Nodemailer (Gmail SMTP) |
| Authentication | JWT, Passport.js, Speakeasy (TOTP) |
| PDF Generation | PDFKit |

## 📁 Project Structure

```
sonomed-backend/
├── server.js                 # Main entry point
├── package.json              # Dependencies
├── .env.example              # Environment template
├── .eslintrc.json            # ESLint configuration
├── .prettierrc               # Prettier configuration
├── nodemon.json              # Nodemon configuration
└── src/
    ├── config/               # Configuration files
    │   ├── index.js          # Config exports
    │   ├── constants.js      # Application constants
    │   ├── database.js       # MongoDB connection
    │   ├── redis.js          # Redis connection
    │   ├── minio.js          # MinIO S3 storage
    │   ├── email.js          # Email configuration
    │   ├── security.js       # Security settings
    │   └── google.js         # Google OAuth config
    ├── models/               # Mongoose models
    │   ├── User.js           # Users (students, staff)
    │   ├── Branch.js         # Physical locations
    │   ├── Batch.js          # Course batches
    │   ├── Attendance.js     # Attendance tracking
    │   ├── LeaveRequest.js   # Leave management
    │   ├── StudyMaterial.js  # Course materials
    │   ├── FeeStructure.js   # Fee templates
    │   ├── PaymentRecord.js  # Payment tracking
    │   ├── Notification.js   # Notifications
    │   ├── AuditLog.js       # Security audit logs
    │   └── RefreshToken.js   # JWT refresh tokens
    ├── middleware/           # Express middleware (Phase 3-4)
    ├── controllers/          # Route controllers (Phase 4+)
    ├── services/             # Business logic (Phase 4+)
    ├── routes/               # API routes (Phase 4+)
    ├── utils/                # Utility functions
    │   ├── ApiError.js       # Custom error class
    │   ├── responseHandler.js # Standard responses
    │   ├── helpers.js        # Helper functions
    │   └── catchAsync.js     # Async error wrapper
    └── templates/            # Email templates
        └── email/
```

## 🚀 Getting Started

### Prerequisites

- Node.js >= 18.0.0
- MongoDB >= 6.0
- Redis >= 7.0
- MinIO Server

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd sonomed-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Generate secrets**
   ```bash
   # Generate JWT secrets
   openssl rand -hex 32  # For JWT_SECRET
   openssl rand -hex 32  # For JWT_REFRESH_SECRET
   openssl rand -hex 32  # For COOKIE_SECRET
   openssl rand -hex 32  # For TWO_FACTOR_ENCRYPTION_KEY
   ```

5. **Start services**
   ```bash
   # MongoDB
   sudo systemctl start mongod
   
   # Redis
   sudo systemctl start redis
   
   # MinIO (if using Docker)
   docker run -p 9000:9000 -p 9001:9001 minio/minio server /data --console-address ":9001"
   ```

6. **Run the server**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

### Environment Variables

See `.env.example` for all required environment variables. Key configurations:

| Variable | Description |
|----------|-------------|
| `MONGODB_URI` | MongoDB connection string |
| `REDIS_URL` | Redis connection URL |
| `JWT_SECRET` | Access token secret (64 chars) |
| `JWT_REFRESH_SECRET` | Refresh token secret (64 chars) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `MINIO_*` | MinIO configuration |
| `EMAIL_*` | SMTP configuration |

## 🔒 Security Features

### Authentication
- **Students**: Google OAuth 2.0 (no password)
- **Staff**: Email/Password with mandatory TOTP 2FA
- **JWT**: HS512 algorithm, 15min access tokens, 7-day refresh tokens

### Protection Layers
- Helmet.js security headers
- CORS strict whitelist
- Rate limiting (API: 100/15min, Login: 5/15min)
- Input sanitization (NoSQL injection, XSS, HPP)
- Password: bcrypt (cost 12), history tracking

### Session Management
- Redis-based sessions
- Max 3 concurrent sessions per user
- Session invalidation on IP change
- Token blacklisting on logout

## 📊 Database Models

### User Model
- Core entity for all user types
- Student-specific fields: MBBS registration, medical institution, enrollment number
- Staff-specific fields: 2FA secret, backup codes
- Security fields: password history, failed attempts, lockout

### Payment System
- Variable installments (1-24 per student)
- Customizable due dates and amounts
- Late fee tracking with waiver support
- Multiple payment methods
- Collection reports

### Other Models
- **Branch**: Physical locations
- **Batch**: Course batches with timing/teachers
- **Attendance**: Daily tracking with statistics
- **LeaveRequest**: Leave management workflow
- **StudyMaterial**: MinIO file storage with access control
- **Notification**: Multi-channel notifications
- **AuditLog**: Security event logging (capped at 100MB)

## 🔌 API Endpoints (Planned)

```
/api/auth           - Authentication & 2FA
/api/users          - User management
/api/students       - Student registration
/api/branches       - Branch management
/api/batches        - Batch management
/api/attendance     - Attendance tracking
/api/leaves         - Leave requests
/api/materials      - Study materials
/api/fee-structures - Fee templates
/api/payments       - Payment records
/api/notifications  - Notifications
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

## 📝 Scripts

| Script | Description |
|--------|-------------|
| `npm start` | Start production server |
| `npm run dev` | Start with nodemon |
| `npm test` | Run tests |
| `npm run lint` | Run ESLint |
| `npm run lint:fix` | Fix ESLint issues |
| `npm run format` | Format with Prettier |

## 🚀 Deployment Checklist

- [ ] Create non-root user
- [ ] Configure UFW firewall
- [ ] Setup Fail2Ban
- [ ] Obtain SSL certificates (Let's Encrypt)
- [ ] Configure Nginx reverse proxy
- [ ] Secure MongoDB authentication
- [ ] Secure Redis authentication
- [ ] Setup automated backups
- [ ] Configure monitoring
- [ ] Enable log rotation

## 📄 Standard Response Format

### Success Response
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { },
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 100,
    "pages": 10
  }
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error description",
  "errors": [
    { "field": "email", "message": "Invalid email" }
  ],
  "stack": "..." // Development only
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📜 License

ISC License

## 👥 Authors

SONOMED Team

---

**Current Phase**: Phase 1-2 (Project Setup & Database)

**Next Steps**: Phase 3-4 (Security Foundation & Authentication)
