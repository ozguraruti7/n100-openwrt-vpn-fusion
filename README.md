# N100 OpenWrt VPN Fusion

Custom OpenWrt image project for an Intel N100 x86_64 mini PC.

## Goals
- OpenWrt 25.12.6 (release/build compatibility to be verified)
- UEFI boot, x86/64, ext4 image
- WireGuard and OpenVPN client support
- Policy-based routing for per-device VPN/WAN selection
- Simple LuCI-based management panel
- Fail-open behavior: when a VPN tunnel is unavailable, affected traffic falls back to ordinary WAN (no kill switch)

## Security
Never commit private keys, passwords, tokens, server credentials, or personal IP details. Configure secrets on the router after installation.

## Validation required
The image is not ready until build success and runtime tests cover tunnel status, per-device routing, DNS/IPv6 behavior, reboot persistence, and WAN fallback.
