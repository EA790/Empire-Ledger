# GitHub deploy setup — Empire Ledger

How this workspace pushes to **https://github.com/EA790/Empire-Ledger**.
This file contains **no secrets**. The private key lives outside git in
`.secrets/` and is never committed.

---

## Current state

| Item | Value |
|---|---|
| Remote | `git@github.com:EA790/Empire-Ledger.git` (SSH) |
| Branch | `main` |
| Deploy key (private) | `.secrets/deploy_key` — mode 600, git-ignored |
| Deploy key (public) | `.secrets/deploy_key.pub` |
| SSH config | `.secrets/ssh_config` (points git at the key) |
| Known hosts | `.secrets/known_hosts` (GitHub ED25519, fingerprint verified) |
| Git identity | `Freecode <freecode@users.noreply.github.com>` |

`git` is already configured with:

```
core.sshCommand = ssh -F /home/ubuntu/project/.secrets/ssh_config
```

so plain `git push` works once the key is authorised on GitHub.

---

## One-time step you must do (repo owner)

1. Open https://github.com/EA790/Empire-Ledger/settings/keys
2. **Add deploy key** → Title: `freecode-workspace`
3. Paste the public key below.
4. Tick **Allow write access** (required for push).
5. **Add key**.

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIE+TI28maTH7Foj/w3lnICmzGGp0QtbMCeO86VUOM8xH freecode-empire-ledger
```

After that, `git push` from this workspace works with no further prompts.

---

## Verify from the workspace

```sh
cd /home/ubuntu/project

# 1. Is the key file present and private?
ls -l .secrets/deploy_key
# expect: -rw------- ... .secrets/deploy_key

# 2. Does GitHub accept it? (prints a greeting, not "Permission denied")
ssh -F .secrets/ssh_config -T git@github.com

# 3. Confirm remote + branch
git remote -v
git status -sb

# 4. Push
git push -u origin main
```

If step 2 says `Permission denied (publickey)`, the key is not added yet or
**Allow write access** was not ticked.

---

## Restore the deploy key from scratch

Run this if `.secrets/` is lost (new sandbox, reset workspace, etc.).
It regenerates a key and prints the public half to paste into GitHub again.

```sh
cd /home/ubuntu/project
mkdir -p .secrets && chmod 700 .secrets

ssh-keygen -q -t ed25519 -N "" \
  -C "freecode-empire-ledger" \
  -f .secrets/deploy_key
chmod 600 .secrets/deploy_key

# Pin GitHub's host key (fingerprint must match the published ED25519 value).
curl -s https://api.github.com/meta \
  | python3 -c "import json,sys; print(json.load(sys.stdin)['ssh_key_fingerprints']['SHA256_ED25519'])"
ssh-keyscan -t ed25519 github.com > .secrets/known_hosts
ssh-keygen -lf .secrets/known_hosts     # must equal the fingerprint above

cat > .secrets/ssh_config <<'CFG'
Host github.com
  HostName github.com
  User git
  IdentityFile ~/project/.secrets/deploy_key
  IdentitiesOnly yes
  UserKnownHostsFile ~/project/.secrets/known_hosts
CFG

git remote set-url origin git@github.com:EA790/Empire-Ledger.git
git config core.sshCommand "ssh -F $PWD/.secrets/ssh_config"

echo "Add this public key at https://github.com/EA790/Empire-Ledger/settings/keys"
cat .secrets/deploy_key.pub
```

Expected GitHub host-key fingerprint:

```
SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU
```

---

## Guardrails

- `.secrets/`, `*.keystore`, `node_modules/`, `dist/`, `artifacts/`,
  `test-results/`, `.freecode/` are git-ignored.
- Never paste the private key (`deploy_key`, no `.pub`) into chat, an issue,
  a commit, or a `.env` file.
- A deploy key is scoped to **this one repository** and grants write access
  only while **Allow write access** is enabled. Revoke it from the same
  settings page at any time.
- If a key is ever exposed: delete it at
  `https://github.com/EA790/Empire-Ledger/settings/keys`, then regenerate
  with the section above.

---

## Alternative: GitHub App

A GitHub App is only worth it when you need access to *many* repositories or
per-branch permissions. For a single repo it adds an App ID, private key, and
installation-token refresh loop for no benefit. Use the deploy key unless you
later need cross-repo access.

---

## Notes on the current push

The first import commit is a **checkpoint**: Milestone 4 is mid-flight and
`npx tsc --noEmit` is expected to fail at this commit. Pushing it is safe —
it records history — but do not build/deploy from it until M4 is finished and
tests are green.

---

## Building a signed release APK (CI)

`.github/workflows/build.yml` runs on every push to `main`: typecheck, tests,
web build, then a signed release APK uploaded as an artifact. PRs from forks
run the checks only, since they have no access to secrets.

**Add these four repository secrets** (Settings → Secrets and variables →
Actions → New repository secret). Values only go in GitHub — never in this
repo, a file, or chat.

| Secret | What it is |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 release.jks` of the upload keystore |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias inside the keystore |
| `ANDROID_KEY_PASSWORD` | password for that key |

The key must be the **same** keystore as the last install, or Android refuses
the upgrade. `tools/android_release.py` writes it from the secret into the
generated project, points the release buildType at it, and CI fails if the APK
turn out to be debug-signed (`CN=Android Debug`). Every build bumps
`versionCode` to `github.run_number`.

The `android/` folder is generated and git-ignored; the hand-written Java
plugin lives in `mobile/android/java/` and the script copies it in after
`npx cap add android`.

The SDK step uses `android-actions/setup-android@v4`. v3 installs the `tools`
package that Google removed on 2026-09-15, which fails the job with
`Failed to find package 'tools'` before the project is even touched.

Order matters: `npm run build` must run **before** `npx cap add android`
(otherwise Capacitor warns the web assets are missing) and before
`npx cap sync android` (which errors out without `dist/`).

### Making the keystore (once, on a computer with Java)

If there is no keystore yet, create one and keep the file safe — losing it
means every future build needs an uninstall first:

```sh
keytool -genkeypair -v \
  -keystore empire-release.jks \
  -alias empire \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass 'CHOOSE_A_PASSWORD' \
  -keypass 'CHOOSE_A_PASSWORD' \
  -dname "CN=Empire Ledger, O=Empire Ledger, C=US"

base64 -w0 empire-release.jks > empire-release.b64   # macOS: base64 -i
```

Then add four secrets in GitHub → Settings → Secrets and variables → Actions:

1. `ANDROID_KEYSTORE_BASE64` — the whole contents of `empire-release.b64`
2. `ANDROID_KEYSTORE_PASSWORD` — the password you chose
3. `ANDROID_KEY_ALIAS` — `empire`
4. `ANDROID_KEY_PASSWORD` — the same password

Re-run the workflow (Actions → Android release → Re-run jobs) or push again.

**First install only:** if the APK already on the phone was signed with a
debug key, Android refuses to replace it with a differently-signed build.
Uninstall once, then every later build upgrades in place.

Local dry run:

```sh
ANDROID_KEYSTORE_PASSWORD=x ANDROID_KEY_ALIAS=x ANDROID_KEY_PASSWORD=x python3 tools/android_release.py
```
