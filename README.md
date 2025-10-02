# Medical Reports Upload & Interpretation System

A comprehensive full-stack web application for medical report upload, AI-powered interpretation, and real-time collaboration between testers and doctors.

## 🚀 Features

### Core Functionality
- **File Upload**: Support for PDF, JPG, PNG files up to 20MB with drag & drop interface
- **AI Interpretation**: Automated analysis and interpretation of medical reports using OCR and text analysis
- **Real-time Notifications**: Socket.IO powered instant notifications for new uploads and interpretations
- **Role-based Access Control**: Three user roles - Tester, Doctor, and Admin with specific permissions
- **Audit Logging**: Comprehensive logging of all user actions for compliance and tracking
- **PDF Generation**: Server-side generation of printable reports with hospital branding

### User Roles & Permissions

#### 👤 **Tester**
- Upload medical reports
- View their own uploaded reports
- Receive upload confirmations

#### 👨‍⚕️ **Doctor**
- View all medical reports
- Download and print reports
- Add notes and review reports
- Real-time notifications for new uploads
- Access interpretation results
- View audit logs (limited)

#### 👑 **Admin**
- All doctor permissions
- User management (create, update, delete, activate/deactivate)
- Full audit log access
- System statistics and analytics
- Bulk operations and maintenance tasks

### Technical Features
- **Responsive Design**: Mobile-first approach with Tailwind CSS
- **File Processing**: Image optimization and thumbnail generation
- **Search & Filtering**: Advanced filtering by date, status, urgency, etc.
- **Progress Tracking**: Real-time upload progress with visual feedback
- **Security**: JWT authentication, input validation, rate limiting
- **Database**: MongoDB with optimized indexes for performance
- **Caching**: Redis integration for session management
- **Monitoring**: Health checks and error logging

## 🛠️ Tech Stack

### Frontend
- **React 18** - Modern React with hooks and context
- **Vite** - Fast build tool and development server
- **Tailwind CSS** - Utility-first CSS framework
- **Framer Motion** - Smooth animations and transitions
- **React Router** - Client-side routing
- **Socket.IO Client** - Real-time communication
- **Axios** - HTTP client for API calls
- **React Dropzone** - File upload with drag & drop

### Backend
- **Node.js** - JavaScript runtime
- **Express.js** - Web application framework
- **MongoDB** - NoSQL database with Mongoose ODM
- **Socket.IO** - Real-time bidirectional communication
- **JWT** - JSON Web Tokens for authentication
- **Multer** - File upload middleware
- **Sharp** - Image processing
- **PDFKit** - PDF generation
- **Tesseract.js** - OCR for image text extraction
- **pdf-parse** - PDF text extraction
- **Winston** - Logging framework

### DevOps & Deployment
- **Docker** - Containerization
- **Docker Compose** - Multi-container orchestration
- **Nginx** - Reverse proxy and load balancer
- **Redis** - Caching and session storage

## 📋 Prerequisites

- **Node.js** 18+ 
- **Docker** & **Docker Compose**
- **MongoDB** (if running locally without Docker)
- **Git**

## 🚀 Quick Start

### Option 1: Docker Compose (Recommended)

1. **Clone the repository**
```bash
git clone <repository-url>
cd medical-reports-system
```

2. **Start all services**
```bash
docker-compose up -d
```

3. **Access the application**
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000
- MongoDB: localhost:27017

### Option 2: Local Development

1. **Clone and install dependencies**
```bash
git clone <repository-url>
cd medical-reports-system

# Install frontend dependencies
npm install

# Install backend dependencies
cd backend
npm install
cd ..
```

2. **Set up environment variables**
```bash
# Backend
cp backend/env.example backend/.env
# Edit backend/.env with your configuration

# Frontend (optional)
cp .env.example .env
# Edit .env with your configuration
```

3. **Start MongoDB**
```bash
# Using Docker
docker run -d -p 27017:27017 --name mongodb mongo:7.0

# Or use your local MongoDB installation
```

4. **Start the services**
```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
npm run dev
```

## 🔐 Default Credentials

The system comes with pre-configured test users:

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@hospital.com | password123 |
| Doctor | doctor@hospital.com | password123 |
| Tester | tester@hospital.com | password123 |

## 🏗️ Project Structure

```
medical-reports-system/
├── backend/                 # Node.js backend
│   ├── models/             # MongoDB models
│   ├── routes/             # API routes
│   ├── middleware/         # Custom middleware
│   ├── utils/              # Utility functions
│   ├── uploads/            # File uploads
│   ├── logs/               # Application logs
│   └── server.js           # Entry point
├── src/                    # React frontend
│   ├── components/         # Reusable components
│   ├── pages/              # Page components
│   ├── context/            # React context providers
│   └── App.jsx             # Main app component
├── public/                 # Static assets
├── docker-compose.yml      # Docker services
├── Dockerfile.frontend     # Frontend container
└── README.md
```

## 🔧 Configuration

### Backend Environment Variables

```env
# Database
MONGODB_URI=mongodb://localhost:27017/medical_reports

# JWT
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRES_IN=7d

# Server
PORT=5000
NODE_ENV=development

# File Upload
MAX_FILE_SIZE=20971520
UPLOAD_PATH=uploads/

# Hospital Info
HOSPITAL_NAME=General Hospital
HOSPITAL_LOGO_URL=http://localhost:5000/assets/logo.png
```

### Frontend Environment Variables

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - User logout

### Reports Endpoints
- `GET /api/reports` - Get reports (with filtering)
- `POST /api/reports/upload` - Upload new report
- `GET /api/reports/:id` - Get specific report
- `PUT /api/reports/:id` - Update report
- `POST /api/reports/:id/download` - Download report
- `POST /api/reports/:id/print` - Generate printable PDF

### User Management (Admin only)
- `GET /api/users` - Get all users
- `POST /api/users` - Create new user
- `PUT /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user

### Audit Logs
- `GET /api/audit` - Get audit logs
- `GET /api/audit/user/:userId` - Get user activity
- `GET /api/audit/report/:reportId` - Get report activity

## 🔍 AI Interpretation Features

The system includes automated interpretation capabilities:

### Text Extraction
- **PDF Reports**: Uses pdf-parse to extract text content
- **Image Reports**: Uses Tesseract.js OCR for text recognition
- **Format Support**: PDF, JPG, JPEG, PNG files

### Analysis Engine
- **Medical Keywords**: Recognizes critical medical terms and conditions
- **Urgency Detection**: Automatically categorizes reports by urgency level
- **Condition Recognition**: Identifies potential medical conditions
- **Value Extraction**: Detects abnormal values and measurements

### Interpretation Output
- **Summary Text**: Human-readable interpretation summary
- **Key Findings**: Bullet-pointed important findings
- **Recommendations**: Suggested next steps
- **Confidence Score**: AI confidence level (0-100%)
- **Urgency Level**: Critical, High, Medium, Low

## 🔔 Real-time Features

### Socket.IO Events
- `newReportUploaded` - New report uploaded notification
- `newReportInterpreted` - AI interpretation completed
- `reportStatusUpdated` - Report status changes
- `userStatusChanged` - User activation/deactivation
- `systemNotification` - System-wide announcements

### Notification Types
- **New Uploads**: Real-time alerts for doctors/admins
- **Interpretation Results**: AI analysis completion notifications
- **Critical Reports**: High-priority alerts with sound notifications
- **Status Updates**: Report review and completion updates

## 📊 Monitoring & Logging

### Audit Logging
All user actions are logged including:
- Login/logout events
- File uploads and downloads
- Report views and modifications
- User management actions
- System access attempts

### Application Logging
- **Winston** logger with multiple levels
- **File rotation** for log management
- **Error tracking** with stack traces
- **Performance monitoring** with request timing

### Health Checks
- Database connectivity
- File system access
- Service availability
- Memory and CPU usage

## 🧪 Testing

### Unit Tests
```bash
# Backend tests
cd backend
npm test

# Frontend tests (if implemented)
npm test
```

### End-to-End Tests (Cypress)
```bash
# Install Cypress
npm install cypress --save-dev

# Run E2E tests
npx cypress open
```

## 🔒 Security Features

### Authentication & Authorization
- **JWT Tokens** with expiration
- **Role-based access control**
- **Password hashing** with bcrypt
- **Session management**

### Input Validation
- **File type validation**
- **File size limits**
- **Input sanitization**
- **SQL injection prevention**

### Rate Limiting
- **API endpoint protection**
- **Upload rate limiting**
- **Login attempt limiting**
- **IP-based restrictions**

### CORS & Headers
- **CORS configuration**
- **Security headers**
- **Content-Type validation**
- **XSS protection**

## 🚀 Deployment

### Production Deployment

1. **Update environment variables**
```bash
# Set production values
NODE_ENV=production
MONGODB_URI=mongodb://production-server:27017/medical_reports
JWT_SECRET=your_strong_production_secret
```

2. **Build and deploy**
```bash
# Build frontend
npm run build

# Start with production profile
docker-compose --profile production up -d
```

3. **SSL Configuration**
- Add SSL certificates to `./ssl/` directory
- Update nginx.conf with SSL settings
- Configure domain names

### Scaling Considerations
- **Load Balancing**: Nginx upstream configuration
- **Database Clustering**: MongoDB replica sets
- **File Storage**: AWS S3 or distributed storage
- **Caching**: Redis cluster for high availability

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Create an issue on GitHub
- Check the documentation
- Review existing issues and discussions

## 📈 Roadmap

### Upcoming Features
- [ ] Advanced AI models for better interpretation
- [ ] Mobile app development
- [ ] Integration with hospital systems (HL7/FHIR)
- [ ] Multi-language support
- [ ] Advanced analytics dashboard
- [ ] Email notifications
- [ ] Report comparison features
- [ ] Telemedicine integration

### Performance Improvements
- [ ] Database query optimization
- [ ] Image compression improvements
- [ ] Caching strategies
- [ ] CDN integration
- [ ] Progressive Web App features

---

**Built with ❤️ for healthcare professionals**#   l a b - r e p o r t  
 