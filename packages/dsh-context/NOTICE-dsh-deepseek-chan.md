# DeepSeek-chan integration notice

This package is a modified vendored copy of `dsh-context` v0.101.0
(upstream commit `ea5e15c7f9b123f6402a24eb686cbee884151756`) by bowenliang123:
https://github.com/bowenliang123/dsh-context

Licensed under the Apache License, Version 2.0. The original `LICENSE` and
upstream source, tests, documentation and attribution are preserved. Changes:

- renamed the package to `@local/dsh-deepseek-context` for nested mounting;
- resolved package metadata through the nested package's own identity;
- registered `/ds-context` as an alias of `/context`;
- added `src/client/styles/deepseek-chan.css` for the DeepSeek-chan skin.

Upstream updates are applied by the parent project's `update:ds-context` command,
which fetches a pinned tag, reapplies the integration patch layer, validates, and
only then replaces the local built package.
