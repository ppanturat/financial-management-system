# Financial Management System — Developer Specification

# 1. Overview

The **Financial Management System** is a web-based application designed to manage **Quotations, Invoices, and Receipts** with full approval workflows, notifications, and role-based access control.

The system aims to provide a unified platform for financial document handling, ensuring accuracy, transparency, and traceability of every transaction.

---

# 2. System Roles and Permissions

| Role | Description | Permissions |
| --- | --- | --- |
| **Admin** | System administrator with full privileges. | - Manage users- Approve/reject Quotations, Invoices, Receipts- View all data and activity logs |
| **User** | General user responsible for creating documents. | - Create, edit, and view their own Quotations, Invoices, and Receipts- Submit documents for admin approval |

---

# 3. Core Features

## 3.1 Document Management

- **Quotation**
    - Create, edit, delete (if not yet approved)
    - Submit for approval
    - Lock after approval
- **Invoice**
    - Create directly or from an approved Quotation
    - Include item list, due date, tax, and total calculations
    - Submit for approval
- **Receipt**
    - Generate from approved Invoices after payment
    - Record payment details (amount, date, payment method)
    - Submit for approval

## 3.2 Workflow & Approval

- Document lifecycle:
    
    `Draft → Submitted → Approved / Rejected`
    
- Approval actions are restricted to Admin.
- Each status change is logged (with timestamp, actor, and action).

## 3.3 Notification System

- **LINE Messaging API**: Send notifications to users upon submission and approval/rejection.
- **Email (SMTP/SendGrid/Mailgun)**: Send document summaries and approval status updates.

## 3.4 Print & Template System

- Each document type (Quotation, Invoice, Receipt) must support:
    - Template-based print layout (A4 format)
    - Export to PDF
    - Customizable company logo and header/footer

---

# 4. Technical Stack

| Layer | Technology | Description |
| --- | --- | --- |
| **Frontend** | Next.js + TypeScript | SPA architecture, responsive UI, API integration via Axios/fetch |
| **Backend API** | NestJS (TypeScript) **or** FastAPI (Python) | RESTful API, role-based access control, JWT authentication |
| **Database** | PostgreSQL | Relational DB for core data (users, documents, logs) |
| **Realtime Database** | Supabase Realtime / Firebase Realtime DB | Live document updates and notifications |
| **Notifications** | LINE Messaging API, Email (SMTP/SendGrid/Mailgun) | Asynchronous event-driven messaging |
| **Authentication** | JWT-based | Access token for users, refresh token for session management |
| **Deployment** | Docker + AWS / Render / Vercel | Containerized deployment, environment-based configuration |

---

# 5. API Overview (example endpoints)

| Method | Endpoint | Description | Role |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Authenticate user and return JWT | All |
| `POST` | `/quotation` | Create a quotation | User |
| `GET` | `/quotation/:id` | Get quotation details | User/Admin |
| `PUT` | `/quotation/:id/submit` | Submit for approval | User |
| `PUT` | `/quotation/:id/approve` | Approve quotation | Admin |
| `POST` | `/invoice` | Create invoice | User |
| `POST` | `/receipt` | Create receipt from invoice | User |
| `GET` | `/notifications` | Fetch user notifications | User/Admin |

---

# 6. Data Model (ERD Summary)

**Core Entities:**

- `User` (id, name, email, role, password_hash)
- `Quotation` (id, user_id, status, total, tax, created_at, updated_at)
- `Invoice` (id, quotation_id, status, total, due_date, created_at, updated_at)
- `Receipt` (id, invoice_id, payment_date, amount, status)
- `Notification` (id, user_id, message, type, created_at)
- `Log` (id, action, actor_id, document_id, timestamp)

---

# 7. Functional Flow

1. **User Authentication**
    - Login with credentials → receive JWT.
2. **Document Creation**
    - User creates Quotation → submits for approval.
3. **Admin Approval**
    - Admin approves/rejects → triggers notification.
4. **Invoice & Receipt Generation**
    - Approved Quotation → Invoice → Receipt.
5. **Notification Dispatch**
    - Events trigger LINE and Email notifications.
6. **Printing**
    - User or Admin can generate and print PDF using templates.

---

# 8. Non-Functional Requirements

- **Performance:** Response time <300 ms for standard API calls.
- **Security:** JWT token validation, input sanitization, HTTPS enforcement.
- **Scalability:** Support for horizontal scaling using Docker containers.
- **Maintainability:** Clear modular architecture (frontend, API, DB, notifications).
- **Logging & Monitoring:** Server logs for all API requests and approval actions.

---

# 9. Optional Enhancements

- Dashboard with sales and approval metrics.
- Template customization per company.
- Multi-language interface.
- Integration with payment gateways (Stripe, Omise, etc.).

---

# 10. Deliverables

- Source code for frontend, backend, and database schema.
- API documentation (Swagger/OpenAPI preferred).
- System setup guide (Dockerfile, .env.example).
- Sample data and print templates.
- Demonstration video or live deployment link.

---

# 11. Template

Financial_Document_Templates.docx