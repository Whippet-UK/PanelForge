import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Download, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { SENSOR_DEFINITIONS } from '../../engine/telemetryEngine';
import { SensorCategory, SensorThresholdRule, TelemetrySnapshot } from '../../types/telemetry';
import { InfoTooltip } from '../help/InfoTooltip';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { pushWorkspaceActivity } from '../../utils/liveActivityLog';
import { PowerCostPanel } from './PowerCostPanel';
import { TelemetryMatrix } from './TelemetryMatrix';
import type { PowerCostSummary, TariffSettings } from '../../utils/powerCost';

interface SensorsWorkspaceProps {
  telemetry: TelemetrySnapshot;
  alertRules: SensorThresholdRule[];
  onSaveAlertRules: (rules: SensorThresholdRule[]) => void;
  onResetMinMax: () => void;
  powerSummary: PowerCostSummary;
  powerSettings: TariffSettings;
  onUpdatePowerSettings: (next: TariffSettings) => void;
  onResetPowerUsage: () => void;
  floatingPowerOpen: boolean;
  onToggleFloatingPower: () => void;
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
  alertRules,
  onSaveAlertRules,
  onResetMinMax,
  powerSummary,
  powerSettings,
  onUpdatePowerSettings,
  onResetPowerUsage,
  floatingPowerOpen,
  onToggleFloatingPower,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | SensorCategory>('All');
  const [networkUnit, setNetworkUnit] = useState<'KB/s' | 'Mbps' | 'MB/s'>('Mbps');
  const [showExtraNetworkSensors, setShowExtraNetworkSensors] = useState(false);
  const [ruleSensorId, setRuleSensorId] = useState<string>(SENSOR_DEFINITIONS[0]?.id ?? 'cpu.package_temp');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [warnAboveInput, setWarnAboveInput] = useState('');
  const [critAboveInput, setCritAboveInput] = useState('');
  const [warnBelowInput, setWarnBelowInput] = useState('');
  const [critBelowInput, setCritBelowInput] = useState('');
  const isNetwork = (id: string) => id === 'net.down_mbps' || id === 'net.up_mbps';
  const convertNetwork = (value: number, id: string) => !isNetwork(id) || networkUnit === 'Mbps' ? value : networkUnit === 'KB/s' ? value * 125 : value / 8;
  const decimalsFor = (sensor: (typeof SENSOR_DEFINITIONS)[number]) => isNetwork(sensor.id) && networkUnit !== 'Mbps' ? 1 : sensor.decimals;
  const unitFor = (sensor: (typeof SENSOR_DEFINITIONS)[number]) => isNetwork(sensor.id) ? networkUnit : sensor.unit;
  const liveCount = telemetry.liveSensorIds.length;
  const allSensors = useMemo(
    () => [...SENSOR_DEFINITIONS, ...telemetry.discoveredSensors],
    [telemetry.discoveredSensors]
  );

  const parseNumOrUndef = (raw: string): number | undefined => {
    const t = raw.trim();
    if (!t) return undefined;
    const n = Number(t);
    return Number.isFinite(n) ? n : undefined;
  };

  /** Called from a matrix tile: select the sensor in the existing rule form and prefill any saved rule. */
  const handleEditAlertFromMatrix = (sensorId: string) => {
    const existing = alertRules.find((r) => r.sensorId === sensorId);
    setRuleSensorId(sensorId);
    setWarnAboveInput(existing?.warnAbove !== undefined ? String(existing.warnAbove) : '');
    setCritAboveInput(existing?.critAbove !== undefined ? String(existing.critAbove) : '');
    setWarnBelowInput(existing?.warnBelow !== undefined ? String(existing.warnBelow) : '');
    setCritBelowInput(existing?.critBelow !== undefined ? String(existing.critBelow) : '');
    setAlertsOpen(true);
    pushWorkspaceActivity({
      scope: 'sensors',
      source: 'Matrix',
      title: `Opened alert rule editor for ${sensorId}`,
      detail: existing ? 'Existing rule values loaded into the form.' : 'No rule saved yet for this sensor.',
    });
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleSensorId) return;
    const warnAbove = parseNumOrUndef(warnAboveInput);
    const critAbove = parseNumOrUndef(critAboveInput);
    const warnBelow = parseNumOrUndef(warnBelowInput);
    const critBelow = parseNumOrUndef(critBelowInput);
    if (warnAbove === undefined && critAbove === undefined && warnBelow === undefined && critBelow === undefined) return;
    const nextRule: SensorThresholdRule = {
      sensorId: ruleSensorId,
      enabled: true,
      ...(warnAbove !== undefined ? { warnAbove } : {}),
      ...(critAbove !== undefined ? { critAbove } : {}),
      ...(warnBelow !== undefined ? { warnBelow } : {}),
      ...(critBelow !== undefined ? { critBelow } : {}),
    };
    const next = [...alertRules.filter((r) => r.sensorId !== ruleSensorId), nextRule];
    onSaveAlertRules(next);
    pushWorkspaceActivity({
      scope: 'sensors',
      source: 'Alerts',
      tone: 'success',
      title: `Saved threshold alert rule for ${ruleSensorId}`,
      detail: [
        warnAbove !== undefined ? `Warn >= ${warnAbove}` : '',
        critAbove !== undefined ? `Crit >= ${critAbove}` : '',
        warnBelow !== undefined ? `Warn <= ${warnBelow}` : '',
        critBelow !== undefined ? `Crit <= ${critBelow}` : '',
      ].filter(Boolean).join(' · '),
    });
    setWarnAboveInput('');
    setCritAboveInput('');
    setWarnBelowInput('');
    setCritBelowInput('');
  };

  const prevLiveCountRef = useRef<number>(-1);
  useEffect(() => {
    if (prevLiveCountRef.current === liveCount) return;
    const was = prevLiveCountRef.current;
    prevLiveCountRef.current = liveCount;
    if (liveCount > 0 && was <= 0) {
      pushWorkspaceActivity({
        scope: 'sensors',
        source: 'Stream',
        tone: 'success',
        title: `Receiving live hardware sensors (${liveCount} active)`,
        detail: `${telemetry.hardwareInfo.cpuModel} · ${telemetry.hardwareInfo.gpuModel}`,
      });
    } else if (liveCount === 0 && was > 0) {
      pushWorkspaceActivity({
        scope: 'sensors',
        source: 'Stream',
        tone: 'warn',
        title: 'Hardware telemetry stream paused or unavailable',
        mirrorToDebugBar: false,
      });
    }
  }, [liveCount, telemetry.hardwareInfo.cpuModel, telemetry.hardwareInfo.gpuModel]);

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
    pushWorkspaceActivity({
      scope: 'sensors',
      source: 'Export',
      tone: 'success',
      title: `Exported ${rows.length} sensor rows to CSV`,
      detail: `Category: ${category}`,
    });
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
              onClick={() => {
                onResetMinMax();
                pushWorkspaceActivity({ scope: 'sensors', source: 'Stats', title: 'Reset session Min/Max/Average counters' });
              }}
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

        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <span>Only current live hardware readings are shown. Missing or unsupported readings remain unavailable until the sensor source reports them.</span>
          <InfoTooltip
            label="Truthful Live Sensor Policy"
            description="Jinkymark Studio never fakes or estimates hardware readings. Enable LibreHardwareMonitor Options -> Remote Web Server -> Run (port 8085) or launch RTSS for live data."
          />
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
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1">
              Download/upload display units
              <InfoTooltip
                label="Network Rate Units"
                description="Converts the same raw LibreHardwareMonitor bytes/sec throughput into Kilobytes/s, Megabits/s (Mbps), or Megabytes/s (MB/s)."
              />
            </span>
            <select value={networkUnit} onChange={(e) => setNetworkUnit(e.target.value as typeof networkUnit)} className="bg-[#0A0C10] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
              <option value="KB/s">Kilobytes per second (KB/s)</option><option value="Mbps">Megabits per second (Mbps)</option><option value="MB/s">Megabytes per second (MB/s)</option>
            </select>
          </label>
          {category === 'Network' && telemetry.discoveredSensors.some((sensor) => sensor.category === 'Network') && (
            <label className="flex items-center gap-2 text-xs text-slate-500">
              <input type="checkbox" checked={showExtraNetworkSensors} onChange={(e) => setShowExtraNetworkSensors(e.target.checked)} className="accent-red-500" />
              <span>Show extra LibreHardwareMonitor readings</span>
              <InfoTooltip
                label="Extra Discovered Network Nodes"
                description="Reveals secondary network interfaces, loopback adapters, and cumulative data counters discovered dynamically from LHM."
              />
            </label>
          )}
        </div>

        <details
          open={alertsOpen}
          onToggle={(e) => setAlertsOpen((e.currentTarget as HTMLDetailsElement).open)}
          className="rounded-lg border border-slate-800 bg-[#0D1016]"
        >
          <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-slate-200 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 text-amber-400" />
              <span>Live Threshold Alert Rules ({alertRules.filter((r) => r.enabled).length} active)</span>
              <InfoTooltip
                label="Custom Live Threshold Alerts"
                description="Set Warning and Critical numeric bounds per sensor. Breaches highlight matching rows here and add a colored alert rim/glow onto live Designer and Display Window widgets (only on active live readings)."
              />
            </span>
            <span className="text-[10px] text-slate-500">Click to configure</span>
          </summary>
          <div className="border-t border-slate-800 p-3 space-y-2.5">
            <form onSubmit={handleSaveRule} className="flex flex-wrap items-end gap-2">
              <label className="text-[11px] text-slate-400 flex flex-col gap-1 min-w-[210px] flex-1">
                <span>Sensor</span>
                <select
                  value={ruleSensorId}
                  onChange={(e) => setRuleSensorId(e.target.value)}
                  className="bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                >
                  {allSensors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.unit || 'raw'})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1 w-24">
                <span>Warn &gt;=</span>
                <input type="number" step="any" placeholder="e.g. 80" value={warnAboveInput} onChange={(e) => setWarnAboveInput(e.target.value)} className="bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100" />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1 w-24">
                <span>Crit &gt;=</span>
                <input type="number" step="any" placeholder="e.g. 90" value={critAboveInput} onChange={(e) => setCritAboveInput(e.target.value)} className="bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100" />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1 w-24">
                <span>Warn &lt;=</span>
                <input type="number" step="any" placeholder="optional" value={warnBelowInput} onChange={(e) => setWarnBelowInput(e.target.value)} className="bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100" />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1 w-24">
                <span>Crit &lt;=</span>
                <input type="number" step="any" placeholder="optional" value={critBelowInput} onChange={(e) => setCritBelowInput(e.target.value)} className="bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100" />
              </label>
              <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-medium">
                <Plus className="w-3.5 h-3.5" />
                <span>Save Rule</span>
              </button>
            </form>
            {alertRules.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {alertRules.map((rule) => {
                  const s = allSensors.find((item) => item.id === rule.sensorId);
                  const parts = [
                    rule.warnAbove !== undefined ? `W>=${rule.warnAbove}` : '',
                    rule.critAbove !== undefined ? `C>=${rule.critAbove}` : '',
                    rule.warnBelow !== undefined ? `W<=${rule.warnBelow}` : '',
                    rule.critBelow !== undefined ? `C<=${rule.critBelow}` : '',
                  ].filter(Boolean).join(' · ');
                  return (
                    <div key={rule.sensorId} className="inline-flex items-center gap-2 rounded border border-slate-700 bg-[#11151C] px-2.5 py-1 text-[11px]">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={() =>
                          onSaveAlertRules(
                            alertRules.map((r) => r.sensorId === rule.sensorId ? { ...r, enabled: !r.enabled } : r),
                          )
                        }
                        className="accent-red-500"
                      />
                      <span className="text-slate-200 font-medium">{s?.shortLabel ?? rule.sensorId}</span>
                      <span className="font-mono text-slate-400">{parts}</span>
                      <button
                        type="button"
                        onClick={() => onSaveAlertRules(alertRules.filter((r) => r.sensorId !== rule.sensorId))}
                        className="text-slate-500 hover:text-red-400"
                        title="Remove alert rule"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </details>
      </div>

      {/* Dense Telemetry Table */}
      <div className="flex-1 overflow-auto px-6 py-4 space-y-4">
        <TelemetryMatrix telemetry={telemetry} sensors={allSensors} alertRules={alertRules} onEditAlert={handleEditAlertFromMatrix} />
        <PowerCostPanel
          summary={powerSummary}
          settings={powerSettings}
          onUpdateSettings={onUpdatePowerSettings}
          onResetUsage={onResetPowerUsage}
          floatingOpen={floatingPowerOpen}
          onToggleFloating={onToggleFloatingPower}
        />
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

        {/* Dedicated Live Log Window (Sensors has no preview stage) */}
        <div className="mt-4">
          <LiveActivityLogPanel
            scope="sensors"
            title="Sensors Live Action Feed"
            variant="panel"
            emptyText="Live sensor stream states, threshold triggers, rule edits, and CSV exports appear here."
          />
        </div>
      </div>
    </div>
  );
};
