---
"@omnicourse/backend": patch
---

The advisor's redaction now removes the whole of a verification code typed in groups. "OTP 482 913" reached the model as typed, and "OTP là 482 913" as "OTP là [verification code removed] 913". A code of 4 to 8 digits after "OTP", "mã xác thực" or "verification code" is now removed whole, typed in one run or in groups joined by a space, dash, dot or slash.
