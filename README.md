# Conference Networking Tool

A virtual networking platform for conference and meetup attendees to foster meaningful connections.

## Features

- **Detailed User Profiles**: Create profiles with pictures, bios, professional skills, LinkedIn integration, and personalized tags
- **LinkedIn OAuth**: Login with LinkedIn or create a traditional account
- **Real-time Communication**: Connect and chat with attendees
- **Smart Matching**: Find relevant connections based on interests and goals

## Tech Stack

### Backend
- Node.js + Express
- TypeScript
- PostgreSQL
- Passport.js (LinkedIn OAuth 2.0)
- JWT Authentication

### Frontend
- React + TypeScript
- React Router
- Axios for API calls

## Getting Started

### Prerequisites
- Node.js (v18+)
- PostgreSQL (v14+)
- npm or yarn

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Configure your .env file with database credentials and LinkedIn OAuth keys
npm run dev
```

### Frontend Setup

```bash
cd frontend
npm install
npm start
```

### Database Setup

```bash
cd backend
# Create database
createdb conference_networking

# Run migrations
npm run migrate
```

## Environment Variables

### Backend (.env)
```
PORT=5000
DATABASE_URL=postgresql://user:password@localhost:5432/conference_networking
JWT_SECRET=your-jwt-secret
LINKEDIN_CLIENT_ID=your-linkedin-client-id
LINKEDIN_CLIENT_SECRET=your-linkedin-client-secret
LINKEDIN_CALLBACK_URL=http://localhost:5000/auth/linkedin/callback
FRONTEND_URL=http://localhost:3000
```

## Project Structure

```
conference-networking-tool/
├── backend/           # Express API server
│   ├── src/
│   │   ├── config/    # Configuration files
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── types/
│   │   └── utils/
│   └── package.json
├── frontend/          # React application
│   ├── src/
│   └── package.json
└── uploads/           # User uploaded files
```

## License

MIT
