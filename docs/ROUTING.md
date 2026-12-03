# VPN Fusion user guide

The custom LuCI page is designed to keep routing details out of the user's way.

## One-click VPN controls
- Open **VPN → VPN Fusion**.
- Press **Connect** or **Disconnect** for WireGuard or OpenVPN.
- The page shows whether each tunnel interface is connected.
- A VPN interface must first be configured with its server/profile details.

## Device internet selection
Add one entry per device:
- Give it a friendly device name.
- Enter its MAC address (recommended), or its reserved LAN IP.
- Select **WireGuard VPN**, **OpenVPN**, or **Normal internet (WAN)**.
- Save and Apply.

The PBR service is an implementation detail used in the background to apply device-specific routing. The user does not need to open or configure the PBR page.

## Failover behavior
The bundled PBR defaults set `strict_enforcement=0`. When a selected VPN interface is down, matching traffic is allowed to use the main routing table (normally WAN), rather than being deliberately dropped. This must be verified on the target router after installation.

## Important
This first UI version needs runtime testing on OpenWrt 25.12.6. WireGuard and OpenVPN server profiles are not preloaded: credentials and server details must be added privately on the router, never committed to this repository.
