# PatentFind

PatentFind is a web-based patent search and management application developed to help users find and explore patent records more easily. It provides different search options, including keyword search and Boolean search, along with relevant result ranking and spelling suggestions.

The application also includes user authentication, role-based dashboards, and patent management features.

## Features

- Search patents using keywords.
- Boolean search using AND, OR, and NOT operators.
- Display search results based on relevance.
- Spelling suggestions for search queries.
- Patent indexing and optimized search processing.
- User registration and login.
- Email verification and password reset.
- Role-based access for Admin, Attorney, Researcher, and Student.
- Patent upload and management through the admin dashboard.
- Search performance monitoring and benchmarking.
- Audit logging and database management.

## Technologies Used

**Frontend**
- React
- TypeScript
- Vite
- Tailwind CSS

**Backend**
- Node.js
- Express.js
- TypeScript

**Database**
- SQL-based relational database

**Testing**
- Automated backend testing
- Frontend testing
- End-to-end testing
- Search performance testing

## Project Structure

```text
PatentFind/
├── backend/
│   ├── src/
│   │   ├── __tests__/
│   │   ├── config/
│   │   ├── constants/
│   │   ├── controllers/
│   │   ├── db/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/
│   │   ├── search/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── validation/
│   │   └── index.ts
│   ├── package.json
│   └── README.md
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── constants/
│   │   ├── contexts/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── test/
│   │   ├── App.tsx
│   │   └── main.tsx
│   └── package.json
│
└── IMPLEMENTATION_SUMMARY.txt
```

## Getting Started

### Prerequisites

- Node.js
- npm
- Git
- Configured database

### Clone the Repository

```bash
git clone https://github.com/USERNAME/PatentFind.git
cd PatentFind
```

### Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file using `.env.example` and configure the required environment variables.

Start the backend:

```bash
npm run dev
```

### Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL provided by Vite in your browser.

## User Roles

**Admin:** Manages patent records and administrative operations.

**Attorney:** Accesses patent information for legal research.

**Researcher:** Searches and explores patent records.

**Student:** Uses the platform for academic patent research.

## Search Functionality

The search engine includes:

- Keyword-based searching.
- Boolean query processing.
- Inverted indexing.
- Posting-list operations.
- Relevance-based ranking.
- Spelling correction and suggestions.
- Worker-pool-based processing.

## Running Tests

Backend tests:

```bash
cd backend
npm test
```

Frontend tests:

```bash
cd frontend
npm test
```

Refer to the respective `package.json` files for available scripts.

## Project Status

PatentFind is an ongoing project. The application and its features may be updated as development continues.
