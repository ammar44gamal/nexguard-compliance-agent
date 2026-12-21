# PCI DSS v4.0

## PCI-1.2: Network Security Controls
Configure and maintain network security controls (firewalls, security groups, segmentation) restricting inbound and outbound traffic to the cardholder data environment (CDE) to documented business needs.

## PCI-3.5: Protect Stored Account Data
Render Primary Account Numbers (PAN) unreadable anywhere stored using strong cryptography, truncation, tokenization, or keyed hashing, and never store sensitive authentication data after authorization.

## PCI-4.2: Encrypt Cardholder Data in Transit
Protect PAN with strong cryptography (e.g., TLS 1.2+) whenever transmitted over open, public networks, and maintain an inventory of trusted keys and certificates.

## PCI-6.3: Identify and Address Vulnerabilities
Identify security vulnerabilities using reputable sources, assign risk rankings, and install critical/high-severity security patches within one month of release.

## PCI-8.4: Multi-Factor Authentication
Enforce MFA for all access into the CDE, including administrative and non-console access, using phishing-resistant or strong authentication factors.

## PCI-10.2: Audit Logs
Enable automated audit logging capturing all individual user access, privileged actions, invalid logical access attempts, authentication changes, and creation/deletion of system objects.

## PCI-11.3: Vulnerability Scanning and Penetration Testing
Run internal and external vulnerability scans at least quarterly and after significant changes, plus annual network and application penetration testing covering the CDE perimeter and segmentation controls.
