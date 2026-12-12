---
"@omnicourse/backend": patch
---

A guide address that starts with https:// but is not a valid address, such as one with a port above 65535, is now refused with the name of its field. The file check used to accept it, and a portal address that did not parse stopped the guide check with a bare TypeError instead of naming the file.
