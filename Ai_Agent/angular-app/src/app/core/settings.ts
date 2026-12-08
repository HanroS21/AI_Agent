// The thresholds managers can change on the Settings page. The dashboard uses these defaults for anything that has not been changed.

export interface SettingField { key: string; label: string; unit: string; min: number; max: number; step: number; help: string }
export interface SettingGroup { title: string; about: string; fields: SettingField[] }

export const DEFAULT_SETTINGS = {
  slRiskBand: 5,
  abandonAlert: 5,
  renewalDays: 60,
  supportDays: 60,
  mosHealthy: 4.0,
  mosRisk: 3.6,
  recordHealthy: 98,
  recordRisk: 95,
  chanRisk: 80,
  chanBad: 90,
  asrMin: 55,
  dialAbandonMax: 3,
  cliFlaggedMax: 10,
  authSuccessMin: 97,
  teamsFailedMax: 2,
  modelDropPoints: 3,
  modelRetrainDays: 60,
  upgradeProgress: 80,
  upgradeDays: 30,
  aiFlaggedMax: 10,
  adherenceMin: 90,
  shrinkageMax: 20,
  occupancyTarget: 85,
};
export type Settings = typeof DEFAULT_SETTINGS;

export const SETTING_GROUPS: SettingGroup[] = [
  {
    title: 'Clients and contracts',
    about: 'When a client or a contract needs attention.',
    fields: [
      { key: 'slRiskBand', label: 'Service level: at risk band', unit: 'points', min: 1, max: 20, step: 1, help: 'Below target by up to this many points is "at risk". Further below is "action needed".' },
      { key: 'abandonAlert', label: 'Abandoned contacts alert', unit: '%', min: 1, max: 30, step: 0.5, help: 'Raise an alert when a client\'s abandoned contacts are above this.' },
      { key: 'renewalDays', label: 'Contract renewal warning', unit: 'days', min: 7, max: 365, step: 1, help: 'Raise an alert this many days before a contract ends.' },
      { key: 'supportDays', label: 'Support contract warning', unit: 'days', min: 7, max: 365, step: 1, help: 'Raise an alert this many days before support ends.' },
    ],
  },
  {
    title: 'Products',
    about: 'What counts as healthy for each product.',
    fields: [
      { key: 'mosHealthy', label: 'Call quality: healthy from', unit: 'of 5', min: 1, max: 5, step: 0.1, help: 'BTVoice and TeamsCaller call quality at or above this is healthy.' },
      { key: 'mosRisk', label: 'Call quality: at risk from', unit: 'of 5', min: 1, max: 5, step: 0.1, help: 'Below this is "action needed".' },
      { key: 'recordHealthy', label: 'Calls recorded: healthy from', unit: '%', min: 50, max: 100, step: 0.5, help: 'Recording and quality monitoring.' },
      { key: 'recordRisk', label: 'Calls recorded: at risk from', unit: '%', min: 50, max: 100, step: 0.5, help: 'Below this is "action needed".' },
      { key: 'chanRisk', label: 'SIP channels: at risk from', unit: '% at peak', min: 40, max: 100, step: 1, help: 'Capacity planning for the Connect service line.' },
      { key: 'chanBad', label: 'SIP channels: action needed from', unit: '% at peak', min: 40, max: 100, step: 1, help: 'Above this share of channels at peak is "action needed".' },
      { key: 'asrMin', label: 'Answer rate: lowest healthy', unit: '%', min: 10, max: 100, step: 1, help: 'A lower answer rate is flagged as at risk.' },
      { key: 'dialAbandonMax', label: 'Dial IQ: dialler abandon limit', unit: '%', min: 0.5, max: 10, step: 0.1, help: 'Calls the dialler cannot connect to an agent. Above this is "action needed".' },
      { key: 'cliFlaggedMax', label: 'CLI Manager: flagged numbers limit', unit: '%', min: 1, max: 50, step: 1, help: 'Share of numbers labelled spam-likely before an alert is raised.' },
      { key: 'authSuccessMin', label: 'AuthentiCall: lowest success rate', unit: '%', min: 80, max: 100, step: 0.5, help: 'Below this raises an alert.' },
      { key: 'teamsFailedMax', label: 'TeamsCaller: failed calls limit', unit: '%', min: 0.5, max: 20, step: 0.5, help: 'Above this raises an alert.' },
      { key: 'upgradeProgress', label: 'Aheeva 10 upgrade: at risk below', unit: '% done', min: 10, max: 100, step: 1, help: 'An upgrade below this progress with little time left is at risk.' },
      { key: 'upgradeDays', label: 'Aheeva 10 upgrade: time left', unit: 'days', min: 1, max: 180, step: 1, help: '...and this many days or fewer to go-live.' },
    ],
  },
  {
    title: 'Exodus AI and quality',
    about: 'When the AI needs attention.',
    fields: [
      { key: 'modelDropPoints', label: 'Model score drop that needs retraining', unit: 'points', min: 1, max: 20, step: 1, help: 'Compared with last month.' },
      { key: 'modelRetrainDays', label: 'Retrain a model after', unit: 'days', min: 7, max: 365, step: 1, help: 'Raise an alert when a model has not been trained for this long.' },
      { key: 'aiFlaggedMax', label: 'AI answers waiting for review', unit: 'answers', min: 1, max: 200, step: 1, help: 'Raise an alert when more are flagged than this.' },
    ],
  },
  {
    title: 'People and staffing',
    about: 'Staffing figures and flags.',
    fields: [
      { key: 'occupancyTarget', label: 'Target busy level (occupancy)', unit: '%', min: 50, max: 100, step: 1, help: 'How busy people should be on the phones. Used to work out the required staff on the Intervals page.' },
      { key: 'adherenceMin', label: 'Schedule adherence: lowest healthy', unit: '%', min: 50, max: 100, step: 1, help: 'People below this are flagged.' },
      { key: 'shrinkageMax', label: 'Shrinkage: highest healthy', unit: '%', min: 5, max: 60, step: 1, help: 'People above this are flagged.' },
    ],
  },
];
