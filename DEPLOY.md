# Deploying to GitHub Pages

1. Upload the **contents** of this folder (not the zip) to the root of https://github.com/OperationsResearchBit/GameSmithStudio, via web upload or `git add . && git commit && git push`.
2. Add the official `LICENSE` file (see NOTICE.md).
3. In the repo: **Settings > Pages > Build and deployment > Deploy from a branch**, branch `main`, folder `/ (root)`, Save.
4. After a minute the site is live at `https://operationsresearchbit.github.io/GameSmithStudio/`.

`.nojekyll` makes GitHub serve the files as they are. The `.github/workflows/test.yml` workflow runs the tests on every push. Private repos need a plan that supports Pages.

Checklist after deploying: load an example, click a function, change a starting value, download a PNG, and open the AI panel.

To charge for HD export, see [PREMIUM.md](PREMIUM.md).
