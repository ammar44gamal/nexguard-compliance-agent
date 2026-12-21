# OWASP Top 10/ASVS

## ASVS-V1: Architecture, Design, and Threat Modeling
Use threat modeling during design changes, enforce separation of duties and trust boundaries, and document security controls across web and API components.

## ASVS-V2: Authentication
Require strong password policies, breached-password checks, rate limiting against credential stuffing, and phishing-resistant or strong MFA for sensitive accounts.

## ASVS-V3: Session Management
Generate cryptographically random session tokens with sufficient entropy, enforce secure cookie attributes (`HttpOnly`, `Secure`, `SameSite`), and invalidate sessions on logout and timeout.

## ASVS-V4: Access Control
Enforce server-side authorization checks on every request following deny-by-default and least-privilege principles to prevent IDOR and broken function-level access.

## ASVS-V5: Validation, Sanitization, and Encoding
Validate all untrusted input server-side using strict allow-lists, use parameterized queries to prevent injection, and contextually encode output to prevent XSS.

## ASVS-V6: Stored Cryptography
Use modern, authenticated encryption algorithms (e.g., AES-GCM, ChaCha20-Poly1305) and Argon2id/scrypt/bcrypt for password hashing with managed key rotation.

## ASVS-V13: API and Web Service Security
Enforce strict schema validation, authentication, rate limiting, and proper CORS policies across all REST, GraphQL, and gRPC endpoints.
