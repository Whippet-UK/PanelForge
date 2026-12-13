import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Search } from 'lucide-react';
import { SENSOR_DEFINITIONS } from '../../engine/telemetryEngine';
import { SensorCategory, TelemetrySnapshot } from '../../types/telemetry';

interface SensorsWorkspaceProps {
  telemetry: TelemetrySnapshot;
  onResetMinMax: () => void;
}

const CATEGORIES: Array<'All' | SensorCategory> = [
  'All',
  'CPU',
  'GPU',
  'Motherboard',
  'System Memory',
  'DIMM',
  'Cooling & Fans',
  'Power & Rails',
  'Storage & SMART',
  'Network',
  'Other',
];

export const SensorsWorkspace: React.FC<SensorsWorkspaceProps> = ({
  telemetry,
  onResetMinMax,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | SensorCategory>('All');
  const [networkUnit, setNetworkUnit] = useState<'KB/s' | 'Mbps' | 'MB/s'>('Mbps');
  const [showExtraNetworkSensors, setShowExtraNetworkSensors] = useState(false);
  const isNetwork = (id: string) => id === 'net.down_mbps' || id === 'net.up_mbps';
  const convertNetwork = (value: number, id: string) => !isNetwork(id) || networkUnit === 'Mbps' ? value : networkUnit === 'KB/s' ? value * 125 : value / 8;
  const decimalsFor = (sensor: (typeof SENSOR_DEFINITIONS)[number]) => isNetwork(sensor.id) && networkUnit !== 'Mbps' ? 1 : sensor.decimals;
  const unitFor = (sensor: (typeof SENSOR_DEFINITIONS)[number]) => isNetwork(sensor.id) ? networkUnit : sensor.unit;
  const liveCount = telemetry.liveSensorIds.length;
  const allSensors = useMemo(
    () => [...SENSOR_DEFINITIONS, ...telemetry.discoveredSensors],
    [telemetry.discoveredSensors]
  );

  const filteredSensors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allSensors.filter((s) => {
      if (category !== 'All' && s.category !== category) return false;
      if (category === 'Network' && s.category === 'Network' && s.id.startsWith('lhm.') && !showExtraNetworkSensors) return false;
      if (!q) return true;
      return (
        s.label.toLowerCase().includes(q) ||
        s.shortLabel.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [allSensors, search, category, showExtraNetworkSensors]);

  const handleExportCsv = () => {
    const header = ['Sensor ID', 'Category', 'Sensor Name', 'Current', 'Min', 'Max', 'Average', 'Unit', 'Status', 'Source', 'Received At'];
    const rows = filteredSensors.map((s) => {
      const r = telemetry.readings[s.id];
      return [
        s.id,
        s.category,
        `"${s.label}"`,
        r ? convertNetwork(r.value, s.id).toFixed(decimalsFor(s)) : '',
        r ? convertNetwork(r.min, s.id).toFixed(decimalsFor(s)) : '',
        r ? convertNetwork(r.max, s.id).toFixed(decimalsFor(s)) : '',
        r ? convertNetwork(r.avg, s.id).toFixed(decimalsFor(s)) : '',
        unitFor(s),
        r?.status ?? 'unavailable',
        r?.source ?? 'unavailable',
        r ? new Date(r.updatedAt).toISOString() : '',
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panelforge-sensors-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0A0C10]">
      {/* Hardware Info Strip & Controls */}
      <div className="bg-[#11151C] border-b border-slate-800 px-6 py-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">System Hardware Sensors</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
              <span>{telemetry.hardwareInfo.cpuModel}</span>
              <span aria-hidden="true">·</span>
              <span>{telemetry.hardwareInfo.gpuModel}</span>
              <span aria-hidden="true">·</span>
              <span>{telemetry.hardwareInfo.motherboard}</span>
              <span aria-hidden="true">·</span>
              <span>{telemetry.hardwareInfo.memorySpec}</span>
            </div>
            <div className={`mt-2 inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              liveCount > 0
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : 'border-amber-500/30 bg-amber-950/30 text-amber-300'
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${liveCount > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {liveCount > 0 ? `LIVE · ${liveCount} sensors from hardware` : 'WAITING FOR LIVE SENSORS'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onResetMinMax}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Min/Max</span>
            </button>
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Only current live hardware readings are shown. Missing or unsupported readings remain unavailable until the sensor source reports them.
        </p>

        {/* Search & Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 flex-wrap">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter sensors..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#0A0C10] border border-slate-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">Download/upload display units
            <select value={networkUnit} onChange={(e) => setNetworkUnit(e.target.value as typeof networkUnit)} className="bg-[#0A0C10] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
              <option value="KB/s">Kilobytes per second (KB/s)</option><option value="Mbps">Megabits per second (Mbps)</option><option value="MB/s">Megabytes per second (MB/s)</option>
            </select>
          </label>
          {category === 'Network' && telemetry.discoveredSensors.some((sensor) => sensor.category === 'Network') && (
            <label className="flex items-center gap-2 text-xs text-slate-500">
              <input type="checkbox" checked={showExtraNetworkSensors} onChange={(e) => setShowExtraNetworkSensors(e.target.checked)} className="accent-red-500" />
              Show extra LibreHardwareMonitor readings
            </label>
          )}
        </div>
      </div>

      {/* Dense Telemetry Table */}
      <div className="flex-1 overflow-auto px-6 py-4">
        <div className="border border-slate-800 rounded-lg overflow-hidden bg-[#11151C]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0D1016] text-xs font-semibold text-slate-400">
                <th className="py-2.5 px-4">Sensor</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Current</th>
                <th className="py-2.5 px-4 text-right">Min</th>
                <th className="py-2.5 px-4 text-right">Max</th>
                <th className="py-2.5 px-4 text-right">Average</th>
                <th className="py-2.5 px-4 text-right">Status</th>
                <th className="py-2.5 px-4 text-right">Source · Freshness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filteredSensors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No sensors match "{search}".
                  </td>
                </tr>
              ) : (
                filteredSensors.map((def) => {
                  const reading = telemetry.readings[def.id];
                  const val = reading?.value;
                  const decimals = decimalsFor(def);
                  const unit = unitFor(def);
                  const displayVal = val === undefined ? null : convertNetwork(val, def.id);
                  const status = reading?.status;
                  const statusText =
                    !reading ? 'Unavailable'
                      : status === 'critical'
                      ? '▲ Critical'
                      : status === 'warning'
                        ? '▲ Elevated'
                        : '● Nominal';
                  const statusClass = !reading
                    ? 'text-slate-500'
                    : status === 'critical'
                      ? 'text-red-400 font-semibold'
                      : status === 'warning'
                        ? 'text-amber-400 font-medium'
                        : 'text-emerald-400';

                  return (
                    <tr key={def.id} className="hover:bg-[#161B24]/80 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-100">{def.label}</div>
                        <div className="text-[11px] font-mono text-slate-500">{def.id}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-400">{def.category}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-100">
                        {displayVal === null ? '—' : displayVal.toFixed(decimals)} <span className="text-slate-400 font-normal">{unit}</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                        {reading ? convertNetwork(reading.min, def.id).toFixed(decimals) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                        {reading ? convertNetwork(reading.max, def.id).toFixed(decimals) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                        {reading ? convertNetwork(reading.avg, def.id).toFixed(decimals) : '—'}
                      </td>
                      <td className={`py-2.5 px-4 text-right whitespace-nowrap ${statusClass}`}>
                        {statusText}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span
                          title={reading ? `Received ${new Date(reading.updatedAt).toLocaleString()}` : 'No live reading received'}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          reading
                            ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}>
                          {reading ? `${reading.source} · ${Math.max(0, (telemetry.timestamp - reading.updatedAt) / 1000).toFixed(1)}s` : 'unavailable'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
