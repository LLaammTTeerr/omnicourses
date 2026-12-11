---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

An advisor chat request can no longer stall the server while its personal data is being removed. The advisor chat also removes a home address typed right after "Địa chỉ:" with no space, or after a few words and "là", "is" or ":" ("Địa chỉ thường trú: …", "My address in Vietnam is …"), before the question reaches the model.
