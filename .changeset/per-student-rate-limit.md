---
"@omnicourse/backend": minor
---

Students on one network no longer share a rate limit (#96). After sign-in, each student gets their own 120 requests a minute on each route, so a lab on campus Wi-Fi no longer runs out of plan saves together. Before sign-in, one address may send at most 600 requests a minute on each route. Public pages keep 120 a minute per address, and sign-up, sign-in and account deletion keep 10 a minute per address.
