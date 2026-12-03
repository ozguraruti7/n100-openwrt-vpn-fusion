'use strict';
'require view';
'require rpc';
'require ui';
'require uci';

var callInterfaceDump = rpc.declare({
	object: 'network.interface',
	method: 'dump',
	expect: { interface: [] }
});

var callHostHints = rpc.declare({
	object: 'luci-rpc',
	method: 'getHostHints',
	expect: { '': {} }
});

var callInterfaceUp = rpc.declare({
	object: 'network.interface',
	method: 'up',
	params: [ 'interface' ]
});

var callInterfaceDown = rpc.declare({
	object: 'network.interface',
	method: 'down',
	params: [ 'interface' ]
});

var policyNames = {
	wg_vds: 'VPN Fusion - WireGuard',
	ovpn: 'VPN Fusion - OpenVPN'
};

function getInterface(list, name) {
	return (list || []).find(function (entry) { return entry.interface === name; });
}

function stateLabel(list, name) {
	var item = getInterface(list, name);
	if (!item)
		return _('Not configured');
	return item.up ? _('Connected') : _('Disconnected');
}

function addressList(host) {
	var addresses = host.ipaddrs || host.ipv4 || [];
	if (!Array.isArray(addresses))
		addresses = [ addresses ];
	return addresses.filter(function (addr) { return typeof addr === 'string' && addr.length; });
}

function loadPolicySelection() {
	var result = { wg_vds: { all: false, macs: [] }, ovpn: { all: false, macs: [] } };
	uci.sections('pbr', 'policy').forEach(function (policy) {
		Object.keys(policyNames).forEach(function (iface) {
			if (policy.name !== policyNames[iface])
				return;
			var source = policy.src_addr || '';
			if (Array.isArray(source))
				source = source.join(' ');
			var values = source.split(/[\s,]+/).filter(Boolean);
			if (values.indexOf('0.0.0.0/0') !== -1 || values.indexOf('::/0') !== -1)
				result[iface].all = true;
			else
				result[iface].macs = values.filter(function (value) {
					return /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(value);
				}).map(function (mac) { return mac.toLowerCase(); });
		});
	});
	return result;
}

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('pbr'),
			uci.load('network'),
			callInterfaceDump(),
			callHostHints()
		]);
	},

	render: function (data) {
		var interfaces = data[2] && data[2].interface || [];
		var hints = data[3] || {};
		var selection = loadPolicySelection();
		var devices = Object.keys(hints).map(function (mac) {
			var host = hints[mac] || {};
			var ips = addressList(host);
			return { mac: mac.toLowerCase(), name: host.name || ips[0] || mac, ips: ips };
		}).filter(function (host) {
			return /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(host.mac) && host.ips.length > 0;
		}).sort(function (a, b) {
			return a.name.localeCompare(b.name);
		});

		var root = E('div', { 'class': 'vpn-fusion-page' });

		var style = E('style', {}, `
			.vpn-fusion-page { --vf-bg:#0a1222; --vf-panel:#111d33; --vf-panel-2:#172641; --vf-line:rgba(145,177,225,.17); --vf-text:#edf4ff; --vf-muted:#9eacc4; --vf-blue:#1685ff; --vf-teal:#19d6ae; --vf-red:#ff6978; color:var(--vf-text); max-width:1240px; margin:0 auto; padding:8px 4px 28px; }
			.vpn-fusion-page h2 { font-size:1.95rem; font-weight:800; letter-spacing:-.04em; }
			.vpn-fusion-page h3 { font-size:1.2rem; font-weight:750; margin:0 0 8px; color:var(--vf-text); }
			.vpn-fusion-page h4 { font-size:1.05rem; font-weight:700; margin:0 0 16px; color:var(--vf-text); }
			.vpn-fusion-page .alert-message { background:rgba(22,133,255,.09); border:1px solid rgba(22,133,255,.22); border-radius:14px; color:var(--vf-text); padding:13px 16px; margin:14px 0 20px; }
			.vpn-fusion-summary { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:13px; margin:22px 0 18px; }
			.vpn-fusion-metric { display:flex; align-items:center; gap:13px; min-width:0; padding:17px 15px; border:1px solid var(--vf-line); border-radius:17px; background:linear-gradient(145deg,#172743,#101a2e); box-shadow:0 10px 28px rgba(0,0,0,.13); }
			.vpn-fusion-metric-icon { width:48px; height:48px; flex:0 0 48px; display:grid; place-items:center; border-radius:50%; color:#49b9ff; font-size:1.65rem; font-weight:800; background:rgba(22,133,255,.16); }
			.vpn-fusion-metric-copy { display:flex; flex-direction:column; gap:4px; min-width:0; }
			.vpn-fusion-metric-copy small,.vpn-fusion-metric-copy span { color:var(--vf-muted); font-size:.78rem; }
			.vpn-fusion-metric-copy strong { font-size:1.03rem; overflow-wrap:anywhere; }
			.vpn-fusion-metric-copy strong.is-active { color:var(--vf-teal); } .vpn-fusion-metric-copy strong.is-idle { color:#ff8792; }
			.vpn-fusion-status { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; margin:18px 0 25px; }
			.vpn-fusion-tunnel { position:relative; overflow:hidden; background:linear-gradient(130deg,#142541,#101a2d); border:1px solid var(--vf-line); border-radius:20px; padding:22px; display:flex; align-items:center; justify-content:space-between; gap:16px; min-height:148px; box-shadow:0 12px 30px rgba(0,0,0,.16); }
			.vpn-fusion-tunnel:after { content:""; position:absolute; width:55%; height:2px; right:-5%; bottom:28px; background:linear-gradient(90deg,transparent,var(--vf-teal),transparent); opacity:.65; transform:rotate(-8deg); pointer-events:none; }
			.vpn-fusion-tunnel-copy { position:relative; z-index:1; display:flex; flex-direction:column; gap:18px; min-width:0; }
			.vpn-fusion-tunnel-heading { display:flex; align-items:center; gap:13px; }
			.vpn-fusion-tunnel-heading strong { font-size:1.22rem; color:var(--vf-text); display:block; }
			.vpn-fusion-tunnel-heading small { color:var(--vf-muted); display:block; margin-top:4px; }
			.vpn-fusion-protocol-icon { width:55px; height:55px; flex:0 0 55px; display:grid; place-items:center; border-radius:50%; font-size:1.5rem; font-weight:850; color:white; background:linear-gradient(145deg,#087dff,#13c4e8); }
			.vpn-fusion-protocol-icon.openvpn { background:linear-gradient(145deg,#ff9d22,#f15b25); }
			.vpn-fusion-state { color:var(--vf-muted); font-size:.9rem; font-weight:650; display:flex; align-items:center; gap:8px; }
			.vpn-fusion-dot { width:9px; height:9px; display:inline-block; border-radius:50%; } .vpn-fusion-dot.online { background:var(--vf-teal); box-shadow:0 0 12px var(--vf-teal); } .vpn-fusion-dot.offline { background:#8192ad; }
			.vpn-fusion-tunnel .btn { position:relative; z-index:1; border:0!important; border-radius:999px!important; padding:11px 19px!important; min-width:118px; font-weight:750; background:linear-gradient(110deg,#087cff,#16a6ff)!important; color:white!important; }
			.vpn-fusion-tunnel .cbi-button-reset { background:rgba(255,105,120,.13)!important; color:#ff9aa5!important; border:1px solid rgba(255,105,120,.32)!important; }
			.vpn-fusion-devices { background:linear-gradient(145deg,#111d33,#0e192b); border:1px solid var(--vf-line); border-radius:21px; padding:24px; margin-top:12px; box-shadow:0 12px 30px rgba(0,0,0,.12); }
			.vpn-fusion-devices > p { color:var(--vf-muted); margin:0 0 20px; }
			.vpn-fusion-card { background:rgba(24,41,68,.72); border:1px solid var(--vf-line); border-radius:17px; padding:20px; margin:16px 0; }
			.vpn-fusion-all { display:flex; align-items:center; gap:12px; padding:14px 16px; border-radius:13px; background:rgba(22,133,255,.11); border:1px solid rgba(55,151,255,.24); color:var(--vf-text); cursor:pointer; }
			.vpn-fusion-all input,.vpn-fusion-device input { accent-color:#1685ff; width:18px; height:18px; flex:0 0 auto; }
			.vpn-fusion-muted { color:var(--vf-muted); font-size:.9rem; margin:18px 0 10px; }
			.vpn-fusion-device-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; }
			.vpn-fusion-device { display:flex; align-items:center; gap:12px; min-width:0; padding:13px 14px; border:1px solid var(--vf-line); border-radius:13px; background:rgba(255,255,255,.025); cursor:pointer; }
			.vpn-fusion-device:hover { background:rgba(22,133,255,.09); border-color:rgba(55,151,255,.4); }
			.vpn-fusion-device span { display:flex; flex-direction:column; min-width:0; gap:4px; } .vpn-fusion-device strong { color:var(--vf-text); overflow-wrap:anywhere; } .vpn-fusion-device small { color:var(--vf-muted); font-size:.76rem; overflow-wrap:anywhere; }
			.vpn-fusion-page .cbi-button-positive { background:linear-gradient(110deg,#0cbd9d,#18d8b2)!important; color:#062b2a!important; border:0!important; border-radius:999px!important; padding:12px 22px!important; font-weight:800; margin-top:8px; }
			.vpn-fusion-page button:focus-visible,.vpn-fusion-page input:focus-visible { outline:2px solid var(--vf-blue); outline-offset:3px; }
			@media(max-width:900px) { .vpn-fusion-summary { grid-template-columns:repeat(2,minmax(0,1fr)); } }
			@media(max-width:700px) { .vpn-fusion-page { padding:4px 0 20px; } .vpn-fusion-page h2 { font-size:1.55rem; } .vpn-fusion-summary,.vpn-fusion-status { grid-template-columns:1fr; gap:10px; } .vpn-fusion-tunnel { padding:17px; border-radius:16px; } .vpn-fusion-devices { padding:16px; border-radius:17px; } .vpn-fusion-card { padding:15px; } .vpn-fusion-device-list { grid-template-columns:1fr; } .vpn-fusion-tunnel .btn { min-width:96px; padding:9px 13px!important; } }
			@media(prefers-color-scheme:light) { .vpn-fusion-page { --vf-bg:#f3f6fc; --vf-panel:#fff; --vf-panel-2:#fff; --vf-line:rgba(40,60,95,.15); --vf-text:#17243a; --vf-muted:#5f6f88; } .vpn-fusion-metric,.vpn-fusion-tunnel,.vpn-fusion-devices { background:#fff; box-shadow:0 8px 24px rgba(35,55,90,.07); } .vpn-fusion-card { background:#f7f9fd; } .vpn-fusion-device { background:rgba(30,55,90,.025); } }
		`);;

		root.appendChild(style);
		var notice = E('p', { 'class': 'alert-message' },
			_('Choose All for the whole network, or tick individual devices. Device names are discovered automatically from the router.'));
		root.appendChild(E('h2', {}, _('VPN Fusion')));
		root.appendChild(notice);

		var wan = getInterface(interfaces, 'wan');
		var summary = E('div', { 'class': 'vpn-fusion-summary' });
		[
			{ title: _('Internet / WAN'), value: wan ? (wan.up ? _('Connected') : _('Disconnected')) : _('Not detected'), detail: _('Main internet connection'), icon: '◎', active: !!(wan && wan.up) },
			{ title: _('WireGuard'), value: stateLabel(interfaces, 'wg_vds'), detail: _('VPN tunnel status'), icon: '⬡', active: !!((getInterface(interfaces, 'wg_vds') || {}).up) },
			{ title: _('OpenVPN'), value: stateLabel(interfaces, 'ovpn'), detail: _('VPN tunnel status'), icon: '◈', active: !!((getInterface(interfaces, 'ovpn') || {}).up) },
			{ title: _('Network devices'), value: String(devices.length), detail: _('Known devices'), icon: '▣', active: devices.length > 0 }
		].forEach(function (item) {
			summary.appendChild(E('div', { 'class': 'vpn-fusion-metric' }, [
				E('div', { 'class': 'vpn-fusion-metric-icon' }, item.icon),
				E('div', { 'class': 'vpn-fusion-metric-copy' }, [
					E('small', {}, item.title),
					E('strong', { 'class': item.active ? 'is-active' : 'is-idle' }, item.value),
					E('span', {}, item.detail)
				])
			]));
		});
		root.appendChild(summary);

		var status = E('div', { 'class': 'vpn-fusion-status' });
		['wg_vds', 'ovpn'].forEach(function (name) {
			var connected = !!(getInterface(interfaces, name) || {}).up;
			var label = name === 'wg_vds' ? _('WireGuard') : _('OpenVPN');
			var button = E('button', {
				'class': 'btn cbi-button ' + (connected ? 'cbi-button-reset' : 'cbi-button-action'),
				'click': function () {
					button.disabled = true;
					var action = connected ? callInterfaceDown : callInterfaceUp;
					action(name).then(function () {
						window.location.reload();
					}).catch(function (err) {
						button.disabled = false;
						ui.addNotification(null, E('p', _('Could not change VPN connection: %s').format(err)));
					});
				}
			}, connected ? _('Disconnect') : _('Connect'));
			status.appendChild(E('div', { 'class': 'vpn-fusion-tunnel' }, [
				E('div', { 'class': 'vpn-fusion-tunnel-copy' }, [
					E('div', { 'class': 'vpn-fusion-tunnel-heading' }, [
						E('span', { 'class': 'vpn-fusion-protocol-icon ' + (name === 'wg_vds' ? 'wireguard' : 'openvpn') }, name === 'wg_vds' ? 'W' : 'O'),
						E('div', {}, [
							E('strong', {}, label),
							E('small', {}, name === 'wg_vds' ? _('Fast and secure VPN connection') : _('Flexible VPN connection'))
						])
					]),
					E('div', { 'class': 'vpn-fusion-state' }, [
						E('span', { 'class': 'vpn-fusion-dot ' + (connected ? 'online' : 'offline') }),
						stateLabel(interfaces, name)
					])
				]),
				button
			]));
		});
		root.appendChild(status);

		var chooser = E('section', { 'class': 'vpn-fusion-devices' });
		chooser.appendChild(E('h3', {}, _('Which devices should use each VPN?')));
		chooser.appendChild(E('p', {}, _('The list is populated automatically with devices known to the router. Devices not assigned to a VPN use normal WAN.')));

		var controls = {};
		var allControls = {};
		var deviceControls = {};
		var deviceStates = {
			wg_vds: { all: selection.wg_vds.all, macs: selection.wg_vds.macs.slice() },
			ovpn: { all: selection.ovpn.all, macs: selection.ovpn.macs.slice() }
		};

		function assignedElsewhere(iface, mac) {
			var other = iface === 'wg_vds' ? 'ovpn' : 'wg_vds';
			var ownSelected = deviceStates[iface].macs.indexOf(mac) !== -1;
			return !ownSelected && (deviceStates[other].all || deviceStates[other].macs.indexOf(mac) !== -1);
		}

		function refreshControls() {
			Object.keys(deviceControls).forEach(function (iface) {
				allControls[iface].checked = deviceStates[iface].all;
				allControls[iface].disabled = deviceStates[iface === 'wg_vds' ? 'ovpn' : 'wg_vds'].all && !deviceStates[iface].all;
				deviceControls[iface].forEach(function (entry) {
					entry.input.checked = deviceStates[iface].macs.indexOf(entry.mac) !== -1;
					entry.input.disabled = deviceStates[iface].all || assignedElsewhere(iface, entry.mac);
				});
			});
		}

		['wg_vds', 'ovpn'].forEach(function (iface) {
			var label = iface === 'wg_vds' ? _('WireGuard') : _('OpenVPN');
			var all = E('input', { 'type': 'checkbox', 'change': function (ev) {
				deviceStates[iface].all = ev.target.checked;
				if (ev.target.checked)
					deviceStates[iface].macs = [];
				refreshControls();
			} });
			allControls[iface] = all;
			deviceControls[iface] = [];

			var list = E('div', { 'class': 'vpn-fusion-device-list' });
			devices.forEach(function (device) {
				var input = E('input', { 'type': 'checkbox', 'change': function (ev) {
					var selected = deviceStates[iface].macs;
					if (ev.target.checked && selected.indexOf(device.mac) === -1)
						selected.push(device.mac);
					else if (!ev.target.checked)
						deviceStates[iface].macs = selected.filter(function (mac) { return mac !== device.mac; });
					refreshControls();
				} });
				deviceControls[iface].push({ mac: device.mac, input: input });
				list.appendChild(E('label', { 'class': 'vpn-fusion-device' }, [
					input,
					E('span', {}, [
						E('strong', {}, device.name),
						E('small', {}, device.ips.join(', ') + ' · ' + device.mac)
					])
				]));
			});

			var card = E('div', { 'class': 'vpn-fusion-card' }, [
				E('h4', {}, label),
				E('label', { 'class': 'vpn-fusion-all' }, [ all, E('strong', {}, _('All — entire network')) ]),
				E('p', { 'class': 'vpn-fusion-muted' }, _('Or select one or more devices:')),
				list
			]);
			chooser.appendChild(card);
		});
		refreshControls();

		if (!devices.length)
			chooser.appendChild(E('p', { 'class': 'alert-message' },
				_('No devices were found yet. Connect a device to the LAN or Wi-Fi and refresh this page.')));

		var save = E('button', {
			'class': 'btn cbi-button cbi-button-positive',
			'click': function () {
				save.disabled = true;
				try {
					var wg = deviceStates.wg_vds;
					var ovpn = deviceStates.ovpn;
					if (wg.all && (ovpn.all || ovpn.macs.length) || ovpn.all && wg.macs.length)
						throw _('All network cannot be assigned to both VPNs.');
					var overlap = wg.macs.filter(function (mac) { return ovpn.macs.indexOf(mac) !== -1; });
					if (overlap.length)
						throw _('A device cannot use both VPNs at the same time.');
					uci.sections('pbr', 'policy').forEach(function (policy) {
						if (policy.name === policyNames.wg_vds || policy.name === policyNames.ovpn)
							uci.remove('pbr', policy['.name']);
					});
					Object.keys(policyNames).forEach(function (iface) {
						var state = deviceStates[iface];
						var sources = state.all ? '0.0.0.0/0 ::/0' : state.macs.join(' ');
						if (!sources)
							return;
						var sid = uci.add('pbr', 'policy', iface === 'wg_vds' ? 'vpn_fusion_wg' : 'vpn_fusion_ovpn');
						uci.set('pbr', sid, 'name', policyNames[iface]);
						uci.set('pbr', sid, 'interface', iface);
						uci.set('pbr', sid, 'src_addr', sources);
						uci.set('pbr', sid, 'enabled', '1');
					});
					uci.set('pbr', 'config', 'enabled', '1');
					uci.set('pbr', 'config', 'strict_enforcement', '0');
					uci.save().then(function () {
						return uci.apply(30);
					}).then(function () {
						window.location.reload();
					}).catch(function (err) {
						save.disabled = false;
						ui.addNotification(null, E('p', _('Could not save device assignments: %s').format(err)));
					});
				}
				catch (err) {
					save.disabled = false;
					ui.addNotification(null, E('p', err));
				}
			}
		}, _('Save device selection'));
		chooser.appendChild(save);
		root.appendChild(chooser);

		return root;
	}
});
