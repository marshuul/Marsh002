### Which file do I need?

| System                               | File                                                 |
| ------------------------------------ | ---------------------------------------------------- |
| Windows                              | `Marsh002-…-win-x64.exe`                             |
| Mac with Apple silicon (M1 or newer) | `Marsh002-…-mac-arm64.dmg`                           |
| Mac with an Intel chip               | `Marsh002-…-mac-x64.dmg`                             |
| Ubuntu, Debian, Mint                 | `Marsh002-…-linux-amd64.deb`                         |
| Any other Linux                      | `Marsh002-…-linux-x86_64.AppImage`, or the `.tar.gz` |

**You will see a warning the first time.** These files are not signed with a paid developer
certificate yet, so your system can't name the publisher.

- **Windows:** choose _More info_, then _Run anyway_.
- **Mac:** open the app once and close the warning. Then go to _System Settings → Privacy & Security_
  and choose _Open Anyway_.
- **AppImage:** make the file executable first (`chmod +x`).

Every file is built from this repository by
[GitHub Actions](https://github.com/marshuul/Marsh002/actions/workflows/release.yml), and
`SHA256SUMS.txt` lists their checksums. The app starts in a demo mode that needs no account or key.
