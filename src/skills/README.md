# Security skills

Local copies of the skills Falcon uses when it scans a repository. They are read from disk at run time, so a scan never downloads them.

| Folder | Source | Commit | License |
| --- | --- | --- | --- |
| `security-audit` | [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) | `ff8913ca900023b4b50b7d0db54fb9c321d7d29f` | MIT |
| `security-scan` | [Ray0907/security-scan](https://github.com/Ray0907/security-scan) | `7427679422569263f7890164fbfedccf91402360` | MIT |

`security-audit` supplies the review and verification prompts and the attack classes. `security-scan` supplies the OWASP 2025 mapping and the reporting rules. Falcon does not run the scripts that ship with either skill.

The files are unmodified. To update one, copy the new version over it and change the commit above.
