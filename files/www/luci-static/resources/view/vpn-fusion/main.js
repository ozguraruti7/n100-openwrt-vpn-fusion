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

function interfaceState(list, name) {
	var item = (list || []).find(function (entry) { return entry.interface === name; });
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
			_('Choose a route for each device. With strict enforcement disabled, a disconnected VPN can fall back to the normal WAN route.'));

		var status = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('Connection status')),
			E('div', { 'class': 'table' }, [
				E('div', { 'class': 'tr table-titles' }, [
					E('div', { 'class': 'th' }, _('Interface')),
					E('div', { 'class': 'th' }, _('State'))
				]),
				['wg_vds', 'ovpn', 'wan'].map(function (name) {
					return E('div', { 'class': 'tr' }, [
						E('div', { 'class': 'td' }, name),
						E('div', { 'class': 'td' }, interfaceState(interfaces, name))
					]);
				})
			])
		]);

		var section = map.section(form.TypedSection, 'policy', _('Device routing rules'));
		section.addremove = true;
		section.anonymous = true;
		section.sortable = true;

		var name = section.option(form.Value, 'name', _('Rule name'));
		name.rmempty = false;
		name.placeholder = _('Living room TV');

		var mac = section.option(form.Value, 'src_mac', _('Device MAC address'));
		mac.placeholder = 'AA:BB:CC:DD:EE:FF';
		mac.datatype = 'macaddr';

		var ip = section.option(form.Value, 'src_addr', _('Device IP address (optional)'));
		ip.placeholder = '192.168.1.50';
		ip.datatype = 'ipaddr';

		var target = section.option(form.ListValue, 'interface', _('Route through'));
		target.rmempty = false;
		target.value('wg_vds', _('WireGuard'));
		target.value('ovpn', _('OpenVPN'));
		target.value('wan', _('Normal WAN'));

		var enabled = section.option(form.Flag, 'enabled', _('Enabled'));
		enabled.default = '1';

		return map.render().then(function (node) {
			node.insertBefore(status, node.firstChild);
			return node;
		});
	}
});
