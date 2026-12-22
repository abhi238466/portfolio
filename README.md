::: {align="center"}
# Abhishek Kumar

### Personal Career Portfolio

**Full-Stack Developer · Java Developer · MERN Stack Developer**

A full-stack, data-driven personal portfolio with a public career
website and an Admin Content Management System.

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-5-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)

**[Live Portfolio](#-live-demo) · [GitHub
Repository](https://github.com/abhi238466/portfolio) · [Report an
Issue](https://github.com/abhi238466/portfolio/issues)**
:::

------------------------------------------------------------------------

## Table of Contents

-   [About the Project](#-about-the-project)
-   [Live Demo](#-live-demo)
-   [Features](#-features)
-   [Technology Stack](#-technology-stack)
-   [Application Architecture](#-application-architecture)
-   [Repository Structure](#-repository-structure)
-   [Getting Started](#-getting-started)
-   [Environment Configuration](#-environment-configuration)
-   [Available Scripts](#-available-scripts)
-   [API Overview](#-api-overview)
-   [Authentication and Security](#-authentication-and-security)
-   [Deployment](#-deployment)
-   [Content Management Workflow](#-content-management-workflow)
-   [Performance and Reliability](#-performance-and-reliability)
-   [Testing and Release Checklist](#-testing-and-release-checklist)
-   [Known Limitations and Verification
    Notes](#-known-limitations-and-verification-notes)
-   [Future Improvements](#-future-improvements)
-   [Author](#-author)

------------------------------------------------------------------------

## 📌 About the Project

This repository contains the source code for my **Personal Career
Portfolio**. It is designed to present my professional profile,
technical skills, projects, experience, education, certifications, and
other career-related information in one place.

The application has two primary parts:

1.  **Public Portfolio** --- a responsive website where visitors can
    explore published career information.
2.  **Admin CMS** --- a protected content-management area used to
    create, update, organize, publish, and manage portfolio content.

The portfolio follows a data-driven architecture. Content is stored and
managed through the backend and Admin CMS, then delivered to the public
frontend through API endpoints. This makes it possible to update
eligible portfolio content without manually changing the public page for
every content update.

## 🌐 Live Demo

  -----------------------------------------------------------------------------------------------------
  Resource                            Link
  ----------------------------------- -----------------------------------------------------------------
  Live Portfolio                      **Add your confirmed production Vercel URL here**

  GitHub Repository                   [abhi238466/portfolio](https://github.com/abhi238466/portfolio)

  Backend API                         **Add your confirmed production backend URL here**
  -----------------------------------------------------------------------------------------------------

> The production URLs are intentionally left as placeholders rather than
> publishing guessed or unverified addresses. Replace them after
> confirming the deployed frontend and backend URLs.

------------------------------------------------------------------------

## ✨ Features

### Public Portfolio

-   Responsive layout for desktop, tablet, and mobile screens.
-   Profile information and animated headline presentation.
-   Skills and technology showcase.
-   Projects with detail views and supporting information.
-   Professional experience section.
-   Education and academic information.
-   Certifications and supporting documents.
-   Admin-managed dynamic sections.
-   Public profile and social links.
-   Resume access subject to profile and resume visibility settings.
-   Light and dark appearance modes.
-   Content rendered from backend API data.

### Admin Content Management System

-   Admin login and logout workflows.
-   Backend-verified Admin session.
-   Protected Admin dashboard and CMS routes.
-   Profile and hero content management.
-   Project, experience, education, and certification management.
-   Dynamic section and item management.
-   Publishing, visibility, active-status, and display-order controls.
-   Profile photo and resume management.
-   Configured document and media upload workflows.
-   Password-reset workflow using email OTP.

### Dynamic Sections

The Dynamic Sections module allows the administrator to add portfolio
sections without creating a new frontend component for every content
category.

A section can contain:

-   Title, slug, subtitle, and description.
-   Configurable field definitions.
-   Multiple content items.
-   Item-specific values and descriptions.
-   External links.
-   Images and documents.
-   Timeline information and progress metadata.
-   Visibility, publishing, and display-order settings.

Items are associated with their parent section and are intended to be
displayed together under that section, following the configured order
and public visibility rules.

------------------------------------------------------------------------

## 🧰 Technology Stack

  Layer                 Technologies
  --------------------- ----------------------------------
  Frontend              React 19, React Router
  Build Tool            Vite
  Styling               CSS, Tailwind CSS 4
  Icons                 Lucide React, React Icons
  Animation             Motion
  Backend Runtime       Node.js
  Backend Framework     Express.js 5
  Database              MongoDB, Mongoose
  Authentication        JWT, HTTP-only cookies
  Password Hashing      bcryptjs
  Security Middleware   Helmet, CORS, express-rate-limit
  Upload Handling       Multer, Cloudinary
  Frontend Hosting      Vercel
  Version Control       Git, GitHub

> The package manifests and lockfiles in the repository are the source
> of truth for installed package versions and available scripts.

------------------------------------------------------------------------

## 🏗️ Application Architecture

``` text
                         ┌──────────────────────┐
                         │       Visitors       │
                         │   Administrator     │
                         └──────────┬───────────┘
                                    │
                                    ▼
                         ┌──────────────────────┐
                         │    React Frontend    │
                         │     Vite + CSS       │
                         │      frontend/       │
                         └──────────┬───────────┘
                                    │
                               REST APIs
                                    │
                                    ▼
                         ┌──────────────────────┐
                         │   Express Backend    │
                         │      Node.js         │
                         │      backend/        │
                         └──────────┬───────────┘
                                    │
                       ┌────────────┴────────────┐
                       │                         │
                       ▼                         ▼
              ┌─────────────────┐       ┌─────────────────┐
              │     MongoDB     │       │   Cloudinary    │
              │ Portfolio Data  │       │ Images / Media  │
              │ Admin Records   │       │ Configured Files│
              └─────────────────┘       └─────────────────┘
```

### Architecture Principles

-   Frontend and backend are maintained in separate application
    directories.
-   Public endpoints return information intended for public display.
-   Admin endpoints are protected by backend authentication middleware.
-   MongoDB stores application and portfolio records.
-   Cloudinary is used by configured upload workflows.
-   Frontend route guards improve navigation and user experience, but do
    not replace backend authorization.
-   Secrets and private credentials must remain on the backend.

------------------------------------------------------------------------

## 📁 Repository Structure

``` text
portfolio/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   │   ├── Public/
│   │   │   └── Admin/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── index.css
│   ├── vercel.json
│   ├── vite.config.js
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   └── server.js
│   ├── scripts/
│   └── package.json
│
└── README.md
```

> This is a high-level map of the main application directories.
> Individual modules and files may evolve as the project grows.

------------------------------------------------------------------------

## 🚀 Getting Started

### Prerequisites

Install the following tools before running the project:

-   [Node.js](https://nodejs.org/) (use a version supported by the
    project's dependencies)
-   npm
-   [Git](https://git-scm.com/)
-   MongoDB database or MongoDB Atlas account
-   Cloudinary account for the configured media-upload features
-   Email-provider credentials for the password-reset email workflow

### 1. Clone the Repository

``` bash
git clone https://github.com/abhi238466/portfolio.git
cd portfolio
```

### 2. Install Frontend Dependencies

``` bash
cd frontend
npm install
```

### 3. Install Backend Dependencies

Open a second terminal at the repository root:

``` bash
cd backend
npm install
```

### 4. Configure Environment Variables

Create the backend and frontend environment files as described in the
next section. Use local development URLs while running the applications
locally.

### 5. Start the Backend

From the `backend/` directory:

``` bash
npm run dev
```

The local backend is expected to use the configured port. With
`PORT=5000`, its base URL is:

``` text
http://localhost:5000
```

### 6. Start the Frontend

From the `frontend/` directory, in a separate terminal:

``` bash
npm run dev
```

Vite commonly serves the local frontend at:

``` text
http://localhost:5173
```

Open the URL printed by the Vite development server if it selects a
different port.

------------------------------------------------------------------------

## 🔐 Environment Configuration

Environment variable names must match the names read by the actual
backend and frontend configuration files. The examples below show the
known core settings; integrations may require additional variables.

### Backend --- `backend/.env`

``` env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_long_random_secret
FRONTEND_URL=http://localhost:5173
```

Also configure the Cloudinary and email-provider credentials required by
the backend integrations. Check the backend configuration files for
their exact variable names before adding them.

### Frontend --- `frontend/.env`

``` env
VITE_API_BASE_URL=http://localhost:5000
```

For production, set `VITE_API_BASE_URL` to the actual deployed backend
API origin in the frontend hosting provider's environment settings.

### Environment Variable Safety

-   Never commit `.env` files.
-   Never put `MONGODB_URI`, `JWT_SECRET`, email credentials, or private
    Cloudinary credentials in frontend variables.
-   Variables prefixed with `VITE_` are exposed to the browser bundle;
    use them only for public configuration.
-   Use different credentials and origins for local development and
    production.
-   Rotate any credential that may have been exposed accidentally.

------------------------------------------------------------------------

## 📜 Available Scripts

Run scripts from the relevant application directory.

### Frontend (`frontend/`)

  Command             Purpose
  ------------------- -------------------------------------------------
  `npm run dev`       Starts the Vite development server
  `npm run build`     Creates the production frontend build
  `npm run preview`   Serves the production build locally for preview
  `npm run lint`      Runs the configured Oxlint checks

### Backend (`backend/`)

  -----------------------------------------------------------------------
  Command                             Purpose
  ----------------------------------- -----------------------------------
  `npm run dev`                       Starts the backend with the
                                      configured development runner

  `npm start`                         Starts the backend using the
                                      production start script

  `npm run admin:create`              Runs the Admin creation utility

  `npm test`                          Placeholder script at the time this
                                      README was prepared; it is not a
                                      completed automated test suite
  -----------------------------------------------------------------------

Always check the relevant `package.json` before relying on a script,
because scripts can change as development continues.

------------------------------------------------------------------------

## 🔌 API Overview

The backend separates public portfolio reads from protected Admin
operations.

### Public Portfolio APIs

  ---------------------------------------------------------------------------------------
  Method                  Endpoint                                Purpose
  ----------------------- --------------------------------------- -----------------------
  `GET`                   `/api/health`                           Backend health check

  `GET`                   `/api/profile`                          Public profile
                                                                  information

  `GET`                   `/api/profile/resume`                   Resume delivery when
                                                                  profile and resume
                                                                  visibility permit it

  `GET`                   `/api/hero`                             Public hero content

  `GET`                   `/api/projects`                         Published projects

  `GET`                   `/api/projects/:projectId`              Public project details

  `GET`                   `/api/experience`                       Public experience
                                                                  records

  `GET`                   `/api/experience/:experienceId`         Experience details

  `GET`                   `/api/education`                        Public education
                                                                  records

  `GET`                   `/api/certifications`                   Published
                                                                  certifications

  `GET`                   `/api/dynamic-sections`                 Published public
                                                                  dynamic sections

  `GET`                   `/api/dynamic-sections/:slug`           Public section by slug

  `GET`                   `/api/dynamic-sections/items/:itemId`   Public dynamic item
                                                                  details
  ---------------------------------------------------------------------------------------

### Admin Authentication APIs

  ------------------------------------------------------------------------------
  Method                  Endpoint                       Purpose
  ----------------------- ------------------------------ -----------------------
  `POST`                  `/api/admin/login`             Admin login

  `POST`                  `/api/admin/logout`            Clear the Admin session
                                                         cookie

  `GET`                   `/api/admin/me`                Verify the current
                                                         Admin session

  `POST`                  `/api/admin/forgot-password`   Request a
                                                         password-reset OTP

  `POST`                  `/api/admin/verify-otp`        Verify the OTP and
                                                         obtain reset
                                                         authorization

  `POST`                  `/api/admin/reset-password`    Reset the Admin
                                                         password
  ------------------------------------------------------------------------------

### Protected Admin CMS Route Groups

The following route groups are protected by Admin authentication
middleware in the backend:

-   `/api/admin/profile`
-   `/api/admin/hero`
-   `/api/admin/projects`
-   `/api/admin/experience`
-   `/api/admin/education`
-   `/api/certifications/admin`
-   `/api/admin/dynamic-sections`

The Dynamic Sections Admin router applies `protectAdmin` at router
level, so its section, item, reorder, status, and media-management
routes inherit the protection.

> This is a route-group overview, not a complete API specification.
> Refer to the backend route files and controllers for exact methods,
> payloads, validation rules, and response formats.

------------------------------------------------------------------------

## 🛡️ Authentication and Security

Security must be enforced by the backend, even when the frontend hides
Admin pages from unauthenticated visitors.

### Security mechanisms present in the inspected application routes and configuration

-   Admin login and logout endpoints.
-   Backend Admin session verification through `/api/admin/me`.
-   `protectAdmin` middleware applied to protected Admin route groups.
-   HTTP-only cookie-based Admin session design.
-   Password-reset OTP workflow with rate-limited endpoints.
-   Separate public and Admin routers for profile and Dynamic Sections.
-   Upload middleware on protected Admin media routes.
-   Configured Helmet, CORS, and rate-limiting middleware.
-   Frontend route protection as an additional access-control layer.

### Security rules for deployment

1.  Keep database credentials, JWT secrets, and provider credentials on
    the backend only.
2.  Use HTTPS in production.
3.  Configure CORS for the exact frontend origin(s) that need API
    access.
4.  Review cookie settings for production, including `HttpOnly`,
    `Secure`, and an appropriate `SameSite` policy.
5.  Ensure every sensitive backend route verifies the Admin session and
    required permissions.
6.  Validate file type, file size, and upload ownership on the server.
7.  Keep authentication and password-reset rate limits enabled.
8.  Avoid returning private Admin fields in public API responses.
9.  Do not expose stack traces, secrets, or internal configuration in
    production error responses.
10. Review logs and rotate credentials if a secret is exposed.

> **Security audit status:** This README documents the route-level
> protections and security mechanisms identified during repository
> inspection. It is not a certification that the entire application is
> penetration-tested or production-secure. Cookie behaviour,
> authorization edge cases, upload validation, CORS, rate limits,
> dependency vulnerabilities, and deployment settings still require a
> dedicated security audit and runtime verification.

------------------------------------------------------------------------

## ☁️ Deployment

### Frontend --- Vercel

The frontend is a Vite application. The repository contains a
`frontend/vercel.json` configuration intended to support client-side
routing and response headers.

Recommended Vercel project settings:

  -----------------------------------------------------------------------
  Setting                             Value
  ----------------------------------- -----------------------------------
  Root Directory                      `frontend`

  Framework Preset                    Vite

  Build Command                       `npm run build`

  Output Directory                    `dist`

  Install Command                     `npm install` (or the
                                      package-manager command matching
                                      the committed lockfile)
  -----------------------------------------------------------------------

Add the production API origin in Vercel Project Settings → Environment
Variables:

``` env
VITE_API_BASE_URL=https://YOUR_DEPLOYED_BACKEND_ORIGIN
```

Replace the example with the actual backend origin. Do not add a
trailing API path unless the frontend configuration specifically expects
one.

### Backend --- Node.js Hosting

Deploy the `backend/` application to a Node.js-compatible hosting
provider.

Configure:

-   The install command based on the backend lockfile.
-   The production start command from `backend/package.json` (currently
    documented as `npm start`).
-   MongoDB connection settings.
-   A strong JWT secret.
-   The exact production frontend origin.
-   Cloudinary credentials.
-   Email-provider credentials.
-   Production cookie and HTTPS settings.

After deployment, check the backend health endpoint:

``` text
https://YOUR_DEPLOYED_BACKEND_ORIGIN/api/health
```

Then verify the deployed frontend can reach the backend and that browser
requests using Admin cookies work with the configured CORS and cookie
policies.

### Deployment Verification

A successful hosting build alone does not prove that every application
route works. Verify direct navigation, page refresh, API connectivity,
authentication, and protected endpoints in the deployed environment.

------------------------------------------------------------------------

## 🗂️ Content Management Workflow

1.  Open the portfolio's Admin login page.
2.  Sign in using the configured Admin account.
3.  The frontend checks the current session through `/api/admin/me`.
4.  Open the required CMS module.
5.  Create or update the relevant portfolio content.
6.  Set visibility, publishing status, and display order.
7.  Save the changes.
8.  Confirm that public API responses expose only content intended for
    public viewing.
9.  Open the public portfolio and verify the published result.

Public visibility should be controlled by backend rules. Hiding an
element only in the frontend is not sufficient to protect private
information.

------------------------------------------------------------------------

## ⚡ Performance and Reliability

The project is being prepared with attention to:

-   Reducing initial page-loading time.
-   Avoiding unnecessary blocking between independent public API
    requests.
-   Loading non-critical content progressively where appropriate.
-   Optimizing image and document delivery.
-   Keeping responsive rendering stable across screen sizes.
-   Handling API loading, empty, and error states.
-   Ensuring client-side routes work on direct navigation and refresh.
-   Monitoring frontend and backend failures after deployment.

> Performance improvements must be measured with real browser and
> network testing. This section describes engineering goals; it does not
> claim that performance benchmarks have already been achieved.

------------------------------------------------------------------------

## ✅ Testing and Release Checklist

Use this checklist before treating a release as production-ready.

### Frontend

-   [ ] `npm run build` completes successfully.
-   [ ] `npm run lint` completes successfully.
-   [ ] Public portfolio content loads from the production API.
-   [ ] Loading, empty, and error states behave correctly.
-   [ ] Desktop, tablet, and mobile layouts are checked.
-   [ ] Dark and light theme switching works.
-   [ ] Direct navigation and refresh work on nested routes.
-   [ ] Images, documents, and resume links behave as intended.

### Backend

-   [ ] Backend starts with production environment variables.
-   [ ] MongoDB connection is healthy.
-   [ ] `/api/health` returns the expected response.
-   [ ] Public endpoints return only public-safe data.
-   [ ] Admin endpoints reject unauthenticated requests.
-   [ ] Invalid, expired, and revoked sessions are rejected.
-   [ ] Upload type, size, and ownership validation are checked.
-   [ ] Rate limits are verified.
-   [ ] Password-reset flow is tested end to end.

### Deployment and Security

-   [ ] Vercel build and deployment complete successfully.
-   [ ] Backend deployment is healthy.
-   [ ] Production environment variables are correct.
-   [ ] CORS allows only intended origins.
-   [ ] Cookie flags are correct for HTTPS production.
-   [ ] Security headers are present and reviewed.
-   [ ] No secrets or `.env` files are committed.
-   [ ] Public routes and protected routes are tested in a logged-out
    browser session.
-   [ ] Admin access is tested in a separate authenticated session.
-   [ ] Dependency and security checks are reviewed.

------------------------------------------------------------------------

## ⚠️ Known Limitations and Verification Notes

-   The backend `npm test` script is currently a placeholder, not
    evidence of an automated test suite.
-   Production frontend and backend URLs have not been inserted because
    they must be confirmed from the actual deployment dashboards.
-   Cloudinary and email-provider environment variable names should be
    copied from the backend configuration rather than guessed.
-   Security mechanisms listed above have not all been independently
    penetration-tested.
-   Deployment, browser compatibility, route-refresh behaviour, and
    performance must be verified against the live deployment.
-   API details can change; backend route files remain the authoritative
    reference.

------------------------------------------------------------------------

## 🔭 Future Improvements

Potential areas for continued development:

-   Automated backend API and frontend component tests.
-   End-to-end tests for Admin authentication and CMS workflows.
-   Comprehensive security testing and dependency auditing.
-   Progressive loading and further initial-load optimization.
-   Image transformations and responsive media delivery.
-   Accessibility and keyboard-navigation improvements.
-   Production monitoring and structured error reporting.
-   Expanded CMS capabilities as the portfolio evolves.

Improvements should be marked complete only after implementation and
verification.

------------------------------------------------------------------------

## 👨‍💻 Author

::: {align="center"}
### Abhishek Kumar

**Full-Stack Developer · Java Developer · MERN Stack Developer**

[![GitHub](https://img.shields.io/badge/GitHub-abhi238466-181717?style=for-the-badge&logo=github)](https://github.com/abhi238466)

[GitHub Profile](https://github.com/abhi238466) · [Portfolio
Repository](https://github.com/abhi238466/portfolio)
:::

------------------------------------------------------------------------

::: {align="center"}
If you find this project useful or interesting, feel free to explore the
repository and share feedback.

**Built with care by Abhishek Kumar.**
:::
