# Installing EPUB Markdown Converter with BRAT

This guide covers installing, updating, freezing, reinstalling, and removing EPUB Markdown Converter through Beta Reviewers Auto-update Tester (BRAT). It also explains how the repository owner must publish releases so BRAT can install them.

## Repository address

Use this repository address when BRAT asks for the beta plugin:

```text
https://github.com/femisapien/epub-markdown-converter
```

BRAT also accepts the shorter owner/repository form:

```text
femisapien/epub-markdown-converter
```

## One-click BRAT installer

If BRAT is already installed and enabled, click:

[Install EPUB Markdown Converter with BRAT](obsidian://brat?plugin=femisapien/epub-markdown-converter)

The link uses BRAT's Obsidian protocol handler:

```text
obsidian://brat?plugin=femisapien/epub-markdown-converter
```

After clicking it:

1. Allow the browser or Markdown viewer to open Obsidian if prompted.
2. Confirm that BRAT displays `femisapien/epub-markdown-converter`.
3. Review the selected release.
4. Click **Add Plugin**.
5. Wait for BRAT to report that installation completed.
6. Open **Settings → Community plugins**.
7. Refresh the installed-plugin list if necessary.
8. Enable **EPUB Markdown Converter**.

If the protocol link does nothing, confirm BRAT is installed and enabled, then use Method A below.

## What BRAT does

BRAT reads releases from a GitHub repository, downloads the plugin's compiled release files, places them in the correct Obsidian plugin folder, and can check for later releases. It does not compile the TypeScript source on the user's computer.

For this repository, every installable GitHub release must contain:

```text
main.js
manifest.json
styles.css
```

The included GitHub Actions workflow builds and attaches those files automatically. It also attaches `versions.json` for Obsidian version compatibility metadata.

## Prerequisites

Before starting:

1. Install a version of Obsidian supported by the current BRAT release.
2. Make sure Community Plugins are allowed in the vault.
3. Make sure the EPUB Markdown Converter GitHub repository exists and is reachable from the device.
4. Make sure the repository has at least one completed GitHub Release with `main.js`, `manifest.json`, and `styles.css` attached.
5. For a private repository, prepare a GitHub personal access token with read access to that repository. Public repositories do not normally require a token.

## Method A — install and follow the latest release

Use this method when you want BRAT to update the plugin as newer releases become available.

### Step 1 — install BRAT

1. Open Obsidian.
2. Select **Settings**.
3. Select **Community plugins** in the left sidebar.
4. If Community Plugins are restricted, follow Obsidian's prompt to allow them.
5. Click **Browse**.
6. Search for `BRAT`.
7. Open **BRAT**.
8. Click **Install**.
9. Click **Enable**.
10. Close the Community Plugins browser.

### Step 2 — add EPUB Markdown Converter

1. Open the Obsidian Command Palette using its configured keyboard shortcut or menu command.
2. Search for and select **BRAT: Add a beta plugin for testing**.
3. Paste the final GitHub repository URL:

   ```text
   https://github.com/femisapien/epub-markdown-converter
   ```

4. If BRAT offers a release selector, select the latest version.
5. Click **Add Plugin**.
6. Wait for BRAT to validate the repository, download the release files, and report success.
7. Do not close Obsidian while BRAT is writing the plugin files.

### Step 3 — enable EPUB Markdown Converter

1. Open **Settings → Community plugins**.
2. Refresh the installed-plugin list if EPUB Markdown Converter is not immediately visible.
3. Locate **EPUB Markdown Converter**.
4. Enable it.
5. Open **Settings → EPUB Markdown Converter** and review the source-file and pagination settings before the first conversion.

### Step 4 — verify the installation

1. Put a legally obtained `.epub` file inside the vault.
2. Right-click that file in Obsidian's file explorer.
3. Confirm that **Convert EPUB to Markdown** appears.
4. Alternatively, open the EPUB and search the Command Palette for **EPUB Markdown Converter: Convert active EPUB to Markdown**.
5. For the first test, select **Keep in current location** under **Original EPUB after conversion**. This avoids moving or deleting the source while installation is being verified.
6. Convert the EPUB.
7. Confirm the output structure:

   ```text
   Book Name/
   ├── assets/
   └── Book Name.md
   ```

8. Open the Markdown file and verify headings, page labels, tables, and image links before changing the source-file setting to **Move** or **Delete**.

## Method B — install a frozen release

Use a frozen version when testing must remain reproducible and automatic updates would be undesirable.

1. Open the Command Palette.
2. Run **BRAT: Add a beta plugin with frozen version based on a release tag**.
3. Paste the repository URL.
4. Select or enter the exact release tag, such as:

   ```text
   1.0.0
   ```

5. Confirm the installation.
6. Enable EPUB Markdown Converter in **Settings → Community plugins**.

A frozen installation remains on the selected release until its BRAT configuration is edited or the plugin is reinstalled using another version.

## Updating through BRAT

### Update every BRAT-managed plugin

1. Open the Command Palette.
2. Run **BRAT: Check for updates to all beta plugins and UPDATE**.
3. Wait while BRAT checks GitHub and reloads updated plugins.

### Update only EPUB Markdown Converter

1. Open the Command Palette.
2. Run BRAT's command for choosing a single plugin to update.
3. Select **EPUB Markdown Converter**.
4. Confirm the update.

### Enable update checks at startup

1. Open **Settings → BRAT**.
2. Find the update-at-startup setting.
3. Enable it if automatic checks are desired.

GitHub may cache newly published release information briefly. If a maintainer has just published a release and BRAT does not see it, wait several minutes and check again.

## Reinstalling a damaged or locally modified installation

Use BRAT's reinstall command when the plugin files are missing, corrupted, or were manually changed.

1. Back up any information you need from the plugin folder. Reinstallation replaces downloaded plugin files.
2. Open the Command Palette.
3. Run BRAT's reinstall-plugin command.
4. Select **EPUB Markdown Converter**.
5. Wait for the release files to be downloaded again.
6. Confirm the plugin is enabled under **Settings → Community plugins**.

The converter's settings are normally stored separately in the plugin data file. Nevertheless, review the settings after a reinstall before converting a source EPUB.

## Stopping BRAT updates without uninstalling the plugin

1. Open **Settings → BRAT**.
2. Find EPUB Markdown Converter in the beta-plugin list.
3. Click the red removal control beside it.
4. Confirm removal from BRAT tracking.

Removing the repository from BRAT's tracking list does not necessarily uninstall the already installed plugin. It only stops BRAT from managing its updates.

## Fully uninstalling

1. First remove EPUB Markdown Converter from BRAT's tracked-plugin list.
2. Open **Settings → Community plugins**.
3. Disable **EPUB Markdown Converter**.
4. Select its uninstall option.
5. Confirm that `.obsidian/plugins/epub-markdown-converter/` has been removed if manual verification is needed.

Converted books are normal vault files. Uninstalling the plugin does not delete previously generated Markdown, assets, or EPUB files.

## Troubleshooting

### BRAT says the repository does not exist

Check all of the following:

- Confirm the address is exactly `https://github.com/femisapien/epub-markdown-converter`.
- Confirm the spelling and capitalization of the owner and repository.
- Confirm the repository is public, or configure a token for private-repository access.
- Open the repository URL in a browser while signed out to confirm public visibility.

### BRAT finds the repository but cannot install the plugin

Open the repository's **Releases** page and inspect the chosen release. It must have all three files as individual release assets:

```text
main.js
manifest.json
styles.css
```

A source-code ZIP alone is insufficient. The files must be attached to the GitHub Release by the workflow or manually.

### Release version mismatch

The following three values must be identical:

1. Git tag, for example `1.0.0`.
2. GitHub Release name, for example `1.0.0`.
3. The `version` value inside the released `manifest.json`, for example `"1.0.0"`.

Do not create a `v1.0.0` tag when the manifest says `1.0.0`. The included workflow deliberately expects tags without a leading `v`.

### The plugin installs but is absent from Community plugins

1. Refresh the installed-plugin list.
2. Restart Obsidian if necessary.
3. Confirm that `.obsidian/plugins/epub-markdown-converter/manifest.json` exists.
4. Confirm that the manifest's plugin identifier is `epub-markdown-converter`.
5. Confirm the running Obsidian version satisfies `minAppVersion` in the manifest.

### The plugin appears but cannot be enabled

1. Open Obsidian's developer console and look for an error mentioning `epub-markdown-converter`.
2. Reinstall the plugin through BRAT.
3. Verify that `main.js` is a release asset and is not an HTML error page renamed as JavaScript.
4. If the problem persists, copy the complete error and open a GitHub issue.

### Updates do not appear immediately

1. Confirm the new GitHub Actions release job completed successfully.
2. Confirm the new release is visible on GitHub.
3. Confirm the release tag, release name, and released manifest version match.
4. Wait several minutes for GitHub caching.
5. Run BRAT's single-plugin update command again.
6. If necessary, use BRAT's reinstall command.

### GitHub rate-limit errors

Anonymous GitHub API requests have lower limits. BRAT supports adding a GitHub personal access token in its settings. Use the least privilege needed and do not paste tokens into issues, Markdown files, screenshots, or the plugin repository.

## Private-repository installation

For a private beta:

1. Create a fine-grained GitHub personal access token restricted to the one repository.
2. Grant read-only access to repository contents.
3. Add the token in BRAT's settings according to BRAT's private-repository instructions.
4. Run the normal add-beta-plugin command using the private repository URL.
5. Never commit the token to this repository or store it in an Obsidian note that is synchronized or published insecurely.

## Maintainer guide — publishing a BRAT-compatible release

The repository already contains `.github/workflows/release.yml`. That workflow performs the build, tests, version check, and release-asset upload.

### One-time repository setup

1. Use the existing public repository at `https://github.com/femisapien/epub-markdown-converter`.
2. Push the complete contents of the source ZIP to the repository root. Do not push a containing directory that leaves `manifest.json` one level below the root.
3. Confirm these files are visible at the repository root:

   ```text
   manifest.json
   versions.json
   package.json
   package-lock.json
   styles.css
   .github/workflows/release.yml
   ```

4. Confirm `README.md`, `package.json`, and this guide point to `femisapien/epub-markdown-converter`.
5. Commit and push the repository metadata and documentation.
6. In **GitHub → Settings → Actions → General**, ensure workflows can run and the repository permits the workflow's requested `contents: write` permission.

### Prepare a stable release

1. Choose a semantic version, such as `1.0.0`.
2. Set exactly that version in `manifest.json`.
3. Set exactly that version in `package.json`.
4. Add or update the matching entry in `versions.json`.
5. Add release notes to `CHANGELOG.md`.
6. Run locally:

   ```bash
   npm install
   npm run lint
   npm test
   npm run build
   ```

7. Commit and push the version changes.
8. Create and push a tag without a leading `v`:

   ```bash
   git tag 1.0.0
   git push origin 1.0.0
   ```

9. Open the repository's **Actions** tab and wait for **Release Obsidian plugin** to complete.
10. Open the resulting GitHub Release.
11. Confirm the release name is `1.0.0` and the release assets include `main.js`, `manifest.json`, `styles.css`, and `versions.json`.
12. Test the release using BRAT before announcing it.

### Prepare a beta or prerelease

The workflow also accepts semantic prerelease tags such as:

```text
1.1.0-beta.1
1.1.0-beta.2
```

For each beta:

1. Put the exact prerelease version in `manifest.json` and `package.json`.
2. Update `versions.json` if compatibility changed.
3. Commit and push the version change on the release commit or beta branch.
4. Tag that exact commit:

   ```bash
   git tag 1.1.0-beta.1
   git push origin 1.1.0-beta.1
   ```

5. The workflow detects the hyphen and marks the GitHub Release as a prerelease.
6. Confirm the tag, release name, and released manifest version are identical.
7. Install using BRAT's latest-release mode or frozen-version mode.

Avoid changing only the release tag while leaving a different version in the released manifest. BRAT may attempt to normalize a mismatch, but Obsidian's release process expects exact agreement.

## Maintainer release checklist

- [ ] `manifest.json` version updated.
- [ ] `package.json` version updated.
- [ ] `versions.json` updated when required.
- [ ] `CHANGELOG.md` updated.
- [ ] `npm run lint` passed.
- [ ] `npm test` passed.
- [ ] `npm run build` passed.
- [ ] Tag has no leading `v`.
- [ ] Tag equals release name.
- [ ] Tag equals the released manifest version.
- [ ] GitHub Actions workflow passed.
- [ ] `main.js` attached to the release.
- [ ] `manifest.json` attached to the release.
- [ ] `styles.css` attached to the release.
- [ ] BRAT installation tested in a disposable or backed-up vault.
- [ ] Right-click conversion tested with a real EPUB.
- [ ] Generated Markdown, page labels, tables, and assets inspected.
- [ ] Keep/move/delete behaviors tested separately before public release.

## Authoritative references

- [BRAT quick guide](https://tfthacker.com/brat-quick-guide)
- [BRAT guide for plugin developers](https://github.com/TfTHacker/obsidian42-brat/blob/main/BRAT-DEVELOPER-GUIDE.md)
- [BRAT community-plugin page](https://community.obsidian.md/plugins/obsidian42-brat)
- [Obsidian community-plugin release requirements](https://github.com/obsidianmd/obsidian-releases)
