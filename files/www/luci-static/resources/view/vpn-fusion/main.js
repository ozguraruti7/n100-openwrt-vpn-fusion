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
		var notice = E('p', { 'class': 'alert-message' },
			_('Choose All for the whole network, or tick individual devices. Device names are discovered automatically from the router.'));
		root.appendChild(E('h2', {}, _('VPN Fusion')));
		root.appendChild(notice);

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
				E('div', {}, [
					E('strong', {}, label),
					E('div', { 'class': 'vpn-fusion-state' }, stateLabel(interfaces, name))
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
			var ownSelected = deviceStates[iface].macs.indexOf(mac) !== -1;\n\t\t\treturn !ownSelected && (deviceStates[other].all || deviceStates[other].macs.indexOf(mac) !== -1);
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
