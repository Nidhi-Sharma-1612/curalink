const axios = require('axios');

const BASE = 'https://clinicaltrials.gov/api/v2/studies';

/**
 * Fetches clinical trials from ClinicalTrials.gov v2 API.
 *
 * @param {string} condition  - disease / condition query
 * @param {string} query      - additional search terms
 * @param {string} location   - optional location filter
 * @param {number} limit      - max results (default 50)
 * @returns {Promise<object[]>}
 */
const STOPWORDS = new Set((
  'a an and are as at be by can could do does for from how i in is it latest me my new newest ' +
  'of on or recent should tell that the their there these this to treatment treatments therapy ' +
  'therapies trial trials clinical study studies what when where which who why with versus vs ' +
  'about any best current emerging novel options patients patient research ' +
  'help helps work works effective good cure cures used use using way ways get'
).split(' '));

/**
 * ClinicalTrials.gov's query.term ANDs every word, so a full sentence or a long
 * LLM-expanded query matches almost nothing. Reduce it to distinctive keywords
 * (minus the condition, already in query.cond) joined with OR.
 */
function toTrialTerm(query, condition = '') {
  const condWords = new Set(condition.toLowerCase().split(/\W+/));
  const words = query
    .toLowerCase()
    .replace(/[\u2010-\u2014]/g, '-')
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !condWords.has(w) && !/^\d+(-\d+)?$/.test(w));
  const unique = [...new Set(words)].slice(0, 6);
  return unique.join(' OR ');
}

async function fetchClinicalTrials(condition, query = '', location = '', limit = 50) {
  try {
    const params = {
      pageSize: Math.min(limit, 100),
      format: 'json',
    };

    // query.cond is for disease/condition names (e.g. "lung cancer") — not full sentences.
    // query.term is a general keyword search — use it when condition is absent.
    if (condition) {
      params['query.cond'] = condition;
    }
    const term = condition ? toTrialTerm(query, condition) : query;
    if (term) {
      params['query.term'] = term;
    }
    if (!condition && !query) return [];

    if (location) {
      params['query.locn'] = location;
    }

    const res = await axios.get(BASE, { params, timeout: 30000 });
    const studies = res.data?.studies || [];

    return studies.map((s) => {
      const p = s.protocolSection || {};
      const id = p.identificationModule || {};
      const status = p.statusModule || {};
      const desc = p.descriptionModule || {};
      const eligibility = p.eligibilityModule || {};
      const contacts = p.contactsLocationsModule || {};
      const condModule = p.conditionsModule || {};

      const nctId = id.nctId || '';
      const locations = (contacts.locations || []).slice(0, 3).map((l) => ({
        facility: l.facility || '',
        city: l.city || '',
        country: l.country || '',
      }));

      const centralContacts = (contacts.centralContacts || []).slice(0, 2).map((c) => ({
        name: c.name || '',
        phone: c.phone || '',
        email: c.email || '',
      }));

      return {
        source: 'ClinicalTrials.gov',
        nctId,
        title: id.briefTitle || 'No title',
        status: status.overallStatus || 'Unknown',
        summary: desc.briefSummary || '',
        eligibility: eligibility.eligibilityCriteria || '',
        phase: (p.designModule?.phases || []).join(', ') || 'N/A',
        studyType: p.designModule?.studyType || '',
        startDate: status.startDateStruct?.date || '',
        completionDate: status.completionDateStruct?.date || '',
        conditions: (condModule.conditions || []).join(', '),
        locations,
        contacts: centralContacts,
        url: `https://clinicaltrials.gov/study/${nctId}`,
      };
    });
  } catch (err) {
    console.error('ClinicalTrials fetch error:', err.message);
    return [];
  }
}

module.exports = { fetchClinicalTrials, toTrialTerm };
