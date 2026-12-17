# Documentation

How to install, configure, use and script llama-paddock. Start with [installing the dashboard](installation.md), then add your Ollama hosts. The agent is optional for model management and needed for GPU and host stats, environment editing, restarts and logs.

<!-- The website builds its Docs section from this folder, and this page sets
its sidebar: each ## heading is a group, and each list item that links to a
page is an entry, in this order. Items indented under an entry are nested in a
group named after it. Keep that format. -->

## Install

- [The dashboard](installation.md): Proxmox, Debian/Ubuntu, Docker, source builds, adding hosts and moving the dashboard
- [The agent on Linux](agent-linux.md): install, settings, firewall, updates and removal
- [The agent on Windows](agent-windows.md): the setup, the service and its tray app, settings and updates

## Configure

- [Configuration and login](configuration.md): `config.yaml`, environment variables, login, users and roles, and the data directory
- [Security](security.md): what admins and viewers can do, API tokens, the audit log, exposing the dashboard, lockout, cross-site requests and agent tokens
  - [Reverse proxies](proxy.md): the dashboard behind a proxy, and Ollama behind a proxy that checks a key
  - [Security checks](security-checks.md): what each check on the Security page looks for, and how to fix or dismiss it
- [Prometheus and Grafana](prometheus.md): the `/metrics` endpoint, its scrape token, the metric list and a Grafana dashboard

## Use

- [Using the dashboard](usage.md): fleet overview, Monitor and History, Models and the library browser, test prompts, benchmarks, the GPU/CPU split, Environment, Logs and jobs
- [GPU check](gpu-check.md): when Ollama falls back to the CPU while the GPU is there, why, and how to fix it
- [Fit estimates](fit-estimates.md): whether a model fits a host's GPUs at a context, the largest context that does, and how sure the estimate is
- [Context and reloads](context-and-reloads.md): contexts cut short by clients, and models that load again and again
- [Alerts](alerts.md): alert rules, durations, flapping and what happens when data is missing
- [Gateway](gateway.md): the OpenAI-compatible `/v1` API for apps, gateway keys, their limits and usage, aliases, host groups and rules, and how a host is chosen
- [Operations](operations.md): updates, backups, moving the configuration, prereleases, uninstalling and troubleshooting

## Reference

- [API](api.md): the dashboard's JSON API, API tokens for scripts and Home Assistant, the audit log, and the agent API
- [Architecture](architecture.md): components, ports and source layout

For contributors: [contributing](../CONTRIBUTING.md), the [roadmap](../ROADMAP.md), [agent instructions](../AGENTS.md), the [security policy](../SECURITY.md) and the [Code of Conduct](../CODE_OF_CONDUCT.md).

These guides describe the branch you're viewing. For an installed release, read them at its Git tag.
