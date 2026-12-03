'use strict';
'require view';
'require form';
'require rpc';
'require uci';

var callInterfaceDump = rpc.declare({
	object: 'network.interface',
	method: 'dump',
	expect: { interface: [] }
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

function getInterface(list, name) {
	return (list || []).find(function (entry) { return entry.interface === name; });
}

function stateLabel(list, name) {
	var item = getInterface(list, name);
	if (!item)
		return _('Not configured');
	return item.up ? _('Connected') : _('Disconnected');
}

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('pbr'),
			uci.load('network'),
			callInterfaceDump()
		]);
	},

	render: function (data) {
		var interfaces = data[2] && data[2].interface || [];
		var map = new form.Map('pbr', _('VPN Fusion'),
			_('Simple VPN controls. Connect or disconnect a tunnel with one click; choose which devices use each connection below.'));

		var status = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('VPN connections')),
			E('p', {}, _('Use Connect or Disconnect. Devices assigned to a disconnected VPN can continue through normal WAN.')),
			E('div', { 'class': 'table' }, [
				E('div', { 'class': 'tr table-titles' }, [
					E('div', { 'class': 'th' }, _('Connection')),
					E('div', { 'class': 'th' }, _('Status')),
					E('div', { 'class': 'th' }, _('Action'))
				]),
				['wg_vds', 'ovpn'].map(function (name) {
					var item = getInterface(interfaces, name);
					var connected = item && item.up;
					return E('div', { 'class': 'tr' }, [
						E('div', { 'class': 'td' }, name === 'wg_vds' ? _('WireGuard') : _('OpenVPN')),
						E('div', { 'class': 'td' }, stateLabel(interfaces, name)),
						E('div', { 'class': 'td' }, [
							E('button', {
								'class': 'btn cbi-button ' + (connected ? 'cbi-button-reset' : 'cbi-button-action'),
								'click': function () {
									var action = connected ? callInterfaceDown : callInterfaceUp;
									action(name).then(function () { window.location.reload(); });
								}
							}, connected ? _('Disconnect') : _('Connect'))
						])
					]);
				})
			])
		]);

		var section = map.section(form.TypedSection, 'policy', _('Devices and their internet connection'));
		section.addremove = true;
		section.anonymous = true;
		section.sortable = true;

		var name = section.option(form.Value, 'name', _('Device name'));
		name.rmempty = false;
		name.placeholder = _('Living room TV');

		var mac = section.option(form.Value, 'src_mac', _('Device MAC address'));
		mac.placeholder = 'AA:BB:CC:DD:EE:FF';
		mac.datatype = 'macaddr';

		var ip = section.option(form.Value, 'src_addr', _('Or device IP address'));
		ip.placeholder = '192.168.1.50';
		ip.datatype = 'ipaddr';

		var target = section.option(form.ListValue, 'interface', _('Internet connection'));
		target.rmempty = false;
		target.value('wg_vds', _('WireGuard VPN'));
		target.value('ovpn', _('OpenVPN'));
		target.value('wan', _('Normal internet (WAN)'));

		var enabled = section.option(form.Flag, 'enabled', _('Enabled'));
		enabled.default = '1';

		return map.render().then(function (node) {
			node.insertBefore(status, node.firstChild);
			return node;
		});
	}
});
