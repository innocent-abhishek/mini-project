# PatentFind – Optimized Patent Search System

## About the Project

PatentFind is a web-based application developed to make searching and managing patent information easier and faster.

When working with a large collection of patent records, searching through each record individually can take a considerable amount of time. To address this, we implemented an optimized search mechanism using a persistent inverted index.

The system processes patent information, builds an index of searchable terms, and uses Boolean query operations to retrieve matching patent records efficiently.

The application also provides different access levels for Admin, Student, Researcher, and Attorney users.

## Features

- Search patents using the optimized search mechanism.
- Upload and manage patent records.
- Build and maintain a persistent inverted index.
- Use tokenization and normalization to process patent text.
- Support Boolean operators such as AND, OR, and NOT.
- Retrieve results using posting-list operations.
- View patent details and relevant information.
- Monitor search response times and system performance.
- Provide separate dashboards based on user roles.

## Technologies Used

- **Frontend:** Web technologies
- **Backend:** Node.js
- **Database:** PostgreSQL 18
- **Search Technique:** Inverted Indexing
- **Query Processing:** Boolean Retrieval
- **Version Control:** Git and GitHub

## How the Search Works

The main focus of PatentFind is its optimized search implementation.

The search process works as follows:

1. Patent data is processed and divided into individual terms through tokenization.
2. The terms are normalized to maintain consistency.
3. An inverted index is created to map each term to the patent records containing it.
4. The index is stored persistently so it can be reused.
5. When a user enters a search query, the system processes it and identifies the required Boolean operations.
6. Posting lists are used to find matching patent records.
7. The results are displayed along with their individual response times.

## User Roles

The application supports four types of users:

- **Admin:** Manages patent records, users, and system-related operations.
- **Student:** Searches and views patent information.
- **Researcher:** Uses the system to find patents relevant to research.
- **Attorney:** Searches and reviews patent records for professional use.

## Project Structure

```text
PatentFind/
│
├── backend/
│
├── frontend/
│
├── .gitignore
│
├── IMPLEMENTATION_SUMMARY.txt
│
└── README.md
```

## Objective

The main objective of this project is to develop a patent search system that can handle a large collection of patent records efficiently.

By using persistent inverted indexing and Boolean query processing, we aim to reduce search time and make patent retrieval more efficient.

We also focus on monitoring search performance and improving the system's ability to handle increasing amounts of patent data.

## Future Scope

- Further improve search performance for larger datasets.
- Improve handling of multiple search requests at the same time.
- Optimize index construction and storage.
- Conduct additional performance testing with larger patent collections.

---

**PatentFind** – A project focused on making patent searching simpler and more efficient.
