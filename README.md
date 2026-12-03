# N100 OpenWrt VPN Fusion

Custom OpenWrt image project for an Intel N100 x86_64 mini PC.

## Target image
- OpenWrt 25.12.6, target x86/64, generic profile
- UEFI boot, ext4 combined image
- WireGuard client support
- OpenVPN client support
- Policy-based routing (PBR) LuCI interface
- No kill switch: the intended behavior is WAN fallback when a VPN is unavailable

## Current repository contents
- `.github/workflows/build.yml`: GitHub Actions ImageBuilder workflow
- Build artifact: compressed EFI/ext4 image and SHA256 checksum, when the workflow succeeds

## Important status
The workflow is a first build scaffold, not a finished VPN Fusion product. The custom per-device dashboard and routing controller are not implemented yet. Do not install this image as a finished solution until the build succeeds and the runtime validation below passes.

## Required validation before installation
- Confirm image filename and checksum
- Boot on the N100 in UEFI mode
- Confirm both Ethernet ports and WAN/LAN behavior
- Test WireGuard and OpenVPN independently
- Test per-device routing to WireGuard, OpenVPN, and normal WAN
- Confirm VPN failure returns traffic to WAN (no kill switch)
- Test DNS, IPv6, reboot persistence, and status reporting

## Security
Never commit private keys, passwords, tokens, server credentials, or personal IP details. Configure secrets locally on the router after installation.
