import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { X } from 'lucide-react';
import api from '../../api/axios';
import { getNeedDefinition, TRIP_FIT_CHIPS } from '../../utils/tripFit';
import { formatINR } from '../../utils/currency';

const emptyNeeds = { requirements: [], budgetPerNight: null };

const composeNeeds = (selectedChipIds, customNeeds, budgetValue) => {
  const requirements = new Map();
  for (const chip of TRIP_FIT_CHIPS) {
    if (!selectedChipIds.includes(chip.id)) continue;
    for (const key of chip.requirementKeys) {
      const definition = getNeedDefinition(key);
      if (definition) requirements.set(key, { key, label: definition.label, importance: 2 });
    }
  }
  for (const need of customNeeds.requirements || []) {
    const definition = getNeedDefinition(need.key);
    if (definition && !requirements.has(need.key)) {
      requirements.set(need.key, { key: need.key, label: definition.label, importance: need.importance || 2 });
    }
  }
  const parsedBudget = Number(budgetValue);

  return {
    requirements: [...requirements.values()],
    budgetPerNight: selectedChipIds.includes('budget') && Number.isFinite(parsedBudget) && parsedBudget > 0
      ? parsedBudget
      : null,
  };
};

const TripFitTextForm = ({
  id,
  textareaRef,
  description,
  setDescription,
  onSubmit,
  loading,
  error,
  onClose,
}) => (
  <form onSubmit={onSubmit} className="mt-4 space-y-3">
    <label htmlFor={id} className="sr-only">Describe what matters about this stay</label>
    <textarea
      ref={textareaRef}
      id={id}
      value={description}
      onChange={(event) => setDescription(event.target.value)}
      minLength={8}
      maxLength={1000}
      required
      rows={3}
      placeholder="Remote work, good wifi, step-free access, quiet, under ₹2,500 per night…"
      className="w-full resize-y rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-100"
    />
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <div className="flex justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
      >
        Close
      </button>
      <button
        type="submit"
        disabled={loading}
        className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60"
      >
        {loading ? 'Reading preferences…' : 'Apply preferences'}
      </button>
    </div>
  </form>
);

const TripFitFinder = forwardRef(({ onNeedsChange }, ref) => {
  const [selectedChipIds, setSelectedChipIds] = useState([]);
  const [customNeeds, setCustomNeeds] = useState(emptyNeeds);
  const [budgetValue, setBudgetValue] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDescription, setShowDescription] = useState(false);
  const [showMobileSheet, setShowMobileSheet] = useState(false);
  const desktopTextareaRef = useRef(null);
  const mobileTextareaRef = useRef(null);

  const publishNeeds = (chipIds, parsedNeeds, amount) => {
    onNeedsChange?.(composeNeeds(chipIds, parsedNeeds, amount));
  };

  const openEditor = () => {
    setError('');
    if (window.matchMedia('(max-width: 767px)').matches) {
      setShowMobileSheet(true);
      return;
    }
    setShowDescription(true);
    window.setTimeout(() => desktopTextareaRef.current?.focus(), 0);
  };

  const openTextEditor = () => {
    openEditor();
    if (window.matchMedia('(max-width: 767px)').matches) {
      window.setTimeout(() => mobileTextareaRef.current?.focus(), 0);
    }
  };

  useImperativeHandle(ref, () => ({ openEditor }));

  const toggleChip = (chipId) => {
    const next = selectedChipIds.includes(chipId)
      ? selectedChipIds.filter((id) => id !== chipId)
      : [...selectedChipIds, chipId];
    const nextCustomNeeds = chipId === 'budget' && selectedChipIds.includes(chipId)
      ? { ...customNeeds, budgetPerNight: null }
      : customNeeds;
    const nextBudget = chipId === 'budget' && selectedChipIds.includes(chipId) ? '' : budgetValue;
    setSelectedChipIds(next);
    setCustomNeeds(nextCustomNeeds);
    setBudgetValue(nextBudget);
    publishNeeds(next, nextCustomNeeds, nextBudget);
  };

  const updateBudget = (value) => {
    const next = selectedChipIds.includes('budget') ? selectedChipIds : [...selectedChipIds, 'budget'];
    setSelectedChipIds(next);
    setBudgetValue(value);
    publishNeeds(next, customNeeds, value);
  };

  const removeCustomNeed = (key) => {
    const nextCustomNeeds = {
      ...customNeeds,
      requirements: customNeeds.requirements.filter((need) => need.key !== key),
    };
    setCustomNeeds(nextCustomNeeds);
    publishNeeds(selectedChipIds, nextCustomNeeds, budgetValue);
  };

  const removeBudget = () => {
    const next = selectedChipIds.filter((id) => id !== 'budget');
    const nextCustomNeeds = { ...customNeeds, budgetPerNight: null };
    setSelectedChipIds(next);
    setCustomNeeds(nextCustomNeeds);
    setBudgetValue('');
    publishNeeds(next, nextCustomNeeds, '');
  };

  const clearAll = () => {
    setSelectedChipIds([]);
    setCustomNeeds(emptyNeeds);
    setBudgetValue('');
    setDescription('');
    setError('');
    publishNeeds([], emptyNeeds, '');
  };

  const findNeeds = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/trip-fit', { description, needsOnly: true });
      const parsed = data.data.needs;
      const requirements = (parsed.requirements || []).filter((need) => getNeedDefinition(need.key));
      const parsedBudget = Number(parsed.budgetPerNight);
      if (!requirements.length && !(Number.isFinite(parsedBudget) && parsedBudget > 0)) {
        setError('I couldn’t find a stay preference or nightly budget. Try mentioning an amenity or budget.');
        return;
      }

      const nextCustomNeeds = {
        requirements,
        budgetPerNight: Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : null,
      };
      const nextChipIds = [...new Set([
        ...selectedChipIds,
        ...(nextCustomNeeds.budgetPerNight ? ['budget'] : []),
      ])];
      const nextBudget = nextCustomNeeds.budgetPerNight
        ? String(nextCustomNeeds.budgetPerNight)
        : selectedChipIds.includes('budget') ? budgetValue : '';
      setCustomNeeds(nextCustomNeeds);
      setSelectedChipIds(nextChipIds);
      setBudgetValue(nextBudget);
      publishNeeds(nextChipIds, nextCustomNeeds, nextBudget);
      setShowDescription(false);
      setShowMobileSheet(false);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not understand those preferences. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const selectedChipLabels = selectedChipIds
    .map((id) => TRIP_FIT_CHIPS.find((chip) => chip.id === id))
    .filter(Boolean);
  const quickRequirementKeys = new Set(
    selectedChipLabels.flatMap((chip) => chip.requirementKeys)
  );
  const customRequirementChips = customNeeds.requirements
    .filter((need) => !quickRequirementKeys.has(need.key))
    .map((need) => ({ key: need.key, label: getNeedDefinition(need.key)?.label || need.label }));
  const parsedBudget = Number(budgetValue);

  const renderQuickChips = () => (
    <div className="flex flex-wrap gap-2">
      {TRIP_FIT_CHIPS.map((chip) => {
        const selected = selectedChipIds.includes(chip.id);
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={selected}
            onClick={() => toggleChip(chip.id)}
            className={`rounded-full border px-3.5 py-2 text-sm font-medium transition ${
              selected
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
            }`}
          >
            {chip.label}
          </button>
        );
      })}
      <button
        type="button"
        onClick={openTextEditor}
        className="rounded-full border border-dashed border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-500"
      >
        + Tell us more
      </button>
    </div>
  );

  const renderSelectedNeeds = () => {
    const hasSelections = selectedChipLabels.length || customRequirementChips.length || (selectedChipIds.includes('budget') && parsedBudget > 0);
    if (!hasSelections) return null;

    return (
      <div className="mt-3 flex flex-wrap items-center gap-2" aria-live="polite">
        {selectedChipLabels.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => chip.id === 'budget' ? removeBudget() : toggleChip(chip.id)}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            aria-label={`Remove ${chip.label} preference`}
          >
            {chip.id === 'budget' && parsedBudget > 0 ? `Budget ${formatINR(parsedBudget)}` : chip.label}
            <X className="h-3 w-3" />
          </button>
        ))}
        {customRequirementChips.map((need) => (
          <button
            key={need.key}
            type="button"
            onClick={() => removeCustomNeed(need.key)}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            aria-label={`Remove ${need.label} preference`}
          >
            {need.label}
            <X className="h-3 w-3" />
          </button>
        ))}
        <button
          type="button"
          onClick={clearAll}
          className="px-2 py-1 text-xs font-semibold text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
        >
          Clear all
        </button>
      </div>
    );
  };

  const renderBudgetInput = () => selectedChipIds.includes('budget') && (
    <label className="mt-3 flex max-w-xs items-center gap-3 text-sm text-slate-700">
      Nightly budget
      <span className="flex items-center rounded-xl border border-slate-200 bg-white px-3">
        <span className="text-slate-400">₹</span>
        <input
          type="number"
          min="1"
          value={budgetValue}
          onChange={(event) => updateBudget(event.target.value)}
          placeholder="2,500"
          className="w-28 bg-transparent px-2 py-2 outline-none"
          aria-label="Maximum nightly budget in rupees"
        />
      </span>
    </label>
  );

  return (
    <section id="trip-fit-finder" className="mb-6 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowMobileSheet(true)}
          className="flex items-center gap-2 text-left text-base font-semibold text-slate-900 md:pointer-events-none"
          aria-expanded={showMobileSheet}
        >
          <span aria-hidden="true">✨</span>
          <span>What matters on this trip?</span>
          <span className="text-slate-400 md:hidden" aria-hidden="true">⌄</span>
        </button>
      </div>

      <div className="mt-3 hidden md:block">
        {renderQuickChips()}
        {renderSelectedNeeds()}
        {renderBudgetInput()}
        {showDescription && (
          <TripFitTextForm
            id="trip-fit-description-desktop"
            textareaRef={desktopTextareaRef}
            description={description}
            setDescription={setDescription}
            onSubmit={findNeeds}
            loading={loading}
            error={error}
            onClose={() => {
              setShowDescription(false);
              setError('');
            }}
          />
        )}
      </div>

      <div className="mt-3 md:hidden">
        {renderSelectedNeeds()}
        {error && !showMobileSheet && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
      </div>

      {showMobileSheet && (
        <div className="fixed inset-0 z-[70] md:hidden">
          <button
            type="button"
            aria-label="Close trip preferences"
            onClick={() => setShowMobileSheet(false)}
            className="absolute inset-0 h-full w-full bg-slate-950/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-fit-sheet-title"
            className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl bg-white px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="trip-fit-sheet-title" className="text-lg font-bold text-slate-900">✨ What matters on this trip?</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileSheet(false)}
                aria-label="Close"
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4">
              {renderQuickChips()}
              {renderSelectedNeeds()}
              {renderBudgetInput()}
              <TripFitTextForm
                id="trip-fit-description-mobile"
                textareaRef={mobileTextareaRef}
                description={description}
                setDescription={setDescription}
                onSubmit={findNeeds}
                loading={loading}
                error={error}
                onClose={() => {
                  setShowDescription(false);
                  setShowMobileSheet(false);
                  setError('');
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
});

TripFitFinder.displayName = 'TripFitFinder';

export default TripFitFinder;
