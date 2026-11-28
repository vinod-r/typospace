import { ArrowLeftRight, ArrowRight, ArrowUpRight, Box, CircleHelp, CornerDownRight, Grid2X2, Keyboard as KeyboardIcon, Layers3, RotateCcw, Search, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import dictionaryCopyright from '../node_modules/wordlist-english/Copyright?url&no-inline';
import { compareWords, nearestWords, normalize, typoRadius } from './scoring';

const Keyboard = lazy(() => import('./Keyboard'));
const example = { source: 'SPACES', comparison: 'SLAVES' };
const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });

function formatLikelihood(likelihood) {
  return likelihood > 0 && likelihood < 0.0001 ? '<0.01%' : percentage.format(likelihood);
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  return reduced;
}

function MethodDialog({ dialog }) {
  return (
    <dialog ref={dialog} className="method-dialog" aria-labelledby="method-title">
      <div className="method-heading">
        <h2 id="method-title">How it works</h2>
        <form method="dialog"><button className="icon-button" aria-label="Close"><X size={19} /></button></form>
      </div>
      <p>Each letter you type is treated as a tap at that key’s center. Keys closer to the tap get more weight, and keys beyond {typoRadius} key spacings fall outside the bubble.</p>
      <p>Typospace checks every same-length dictionary word and multiplies the weights for its letters. The percentages are relative to perfectly centered taps, which score 100%. They are model scores based on the keyboard layout.</p>
      <p>Key height shows the weight for the selected tap. Manual comparisons can also show keys outside the bubble.</p>
      <p>Suggestions use <a href={dictionaryCopyright} target="_blank" rel="noreferrer">SCOWL English word lists</a> and a curated set of modern slang.</p>
    </dialog>
  );
}

function WordField({ id, title, value, onChange, icon: Icon, placeholder = 'Type a word', description }) {
  const invalid = Boolean(value.trim() && !normalize(value));
  return (
    <div className="word-field">
      <label htmlFor={id}>{title}</label>
      <div className="input-wrap">
        <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value, event.target.selectionStart)}
          placeholder={placeholder}
          maxLength={48}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          aria-description={description}
        />
        {value && <button className="clear-button" aria-label={`Clear ${title.toLowerCase()}`} onClick={() => {
          onChange('');
          document.getElementById(id).focus();
        }}><X size={15} /></button>}
      </div>
      {invalid && <small id={`${id}-error`} className="field-error">Use letters A–Z.</small>}
    </div>
  );
}

function WordAlignment({ first, second, result, selected, onSelect }) {
  const changes = new Map(result.changes.map((change) => [change.index, change]));
  return (
    <div className="alignment-scroll">
      <div className="alignment" aria-label={`Letter comparison between ${first} and ${second}`}>
        <div className="alignment-labels" aria-hidden="true"><span>FROM</span><span>TO</span></div>
        {[...first].map((letter, index) => {
          const change = changes.get(index);
          const letters = <><span>{letter}</span><span>{second[index]}</span></>;
          return (
            <button
              key={index}
              type="button"
              className={`letter-column ${change ? 'changed' : 'matched'} ${index === selected ? 'selected' : ''}`}
              aria-label={change
                ? `Letter ${index + 1}, ${letter} to ${second[index]}, ${change.likelihood === null ? 'outside tap radius' : `${formatLikelihood(change.likelihood)} relative likelihood`}`
                : `Letter ${index + 1}, ${letter} matches`}
              aria-pressed={index === selected}
              onClick={() => onSelect(index)}
            >{letters}</button>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  const [source, setSource] = useState(example.source);
  const [comparison, setComparison] = useState('');
  const [selection, setSelection] = useState(null);
  const [relief, setRelief] = useState(true);
  const [flatOnly, setFlatOnly] = useState(false);
  const [dictionary, setDictionary] = useState(null);
  const [dictionaryError, setDictionaryError] = useState(false);
  const dialog = useRef();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    let live = true;
    import('./dictionary').then(({ default: list }) => {
      if (live) setDictionary(list);
    }).catch(() => {
      if (live) setDictionaryError(true);
    });
    return () => { live = false; };
  }, []);

  const first = normalize(source);
  const neighbors = useMemo(() => nearestWords(first, dictionary), [first, dictionary]);
  const closest = neighbors[0]?.word;
  const autoCompare = !comparison.trim();
  const second = autoCompare ? (closest ?? '') : normalize(comparison);
  const result = useMemo(() => compareWords(first, second), [first, second]);
  const focus = useMemo(() => {
    const typedWord = selection?.field === 'comparison' ? second : first;
    const index = selection?.index ?? result?.changes[0]?.index ?? (result ? 0 : undefined);
    const letter = typedWord[index];
    if (!letter) return null;
    const change = result?.changes.find((item) => item.index === index);
    return { index, letter, change, matched: Boolean(result && !change) };
  }, [first, second, result, selection]);
  const change = focus?.change;
  const selectable = new Set(result?.changes.flatMap(({ from, to }) => [from, to]));
  const changedWordOutsideDictionary = dictionary && second && !dictionary.entries.has(second);
  const showingRelief = relief && !flatOnly;

  function selectTypedLetter(value, caret, field) {
    const word = normalize(value);
    const index = Math.min(value.slice(0, caret).trimStart().length, word.length) - 1;
    setSelection(word && index >= 0 ? { index, field } : null);
  }

  function updateSource(value, caret = value.length) {
    setSource(value);
    selectTypedLetter(value, caret, 'source');
  }

  function updateComparison(value, caret) {
    setComparison(value);
    if (caret !== undefined) selectTypedLetter(value, caret, 'comparison');
    else setSelection((current) => value || current?.field === 'comparison' ? null : current);
  }

  function selectKey(letter) {
    const matches = result?.changes.filter(({ from, to }) => from === letter || to === letter) ?? [];
    if (!matches.length) return;
    const current = matches.findIndex(({ index }) => index === focus?.index);
    setSelection({ index: matches[(current + 1) % matches.length].index, field: 'source' });
  }

  function resetExample() {
    setSource(example.source);
    setComparison(example.comparison);
    setSelection(null);
    setRelief(true);
  }

  return (
    <>
      <header className="site-header">
        <div className="page-width header-inner">
          <a className="brand" href="./" aria-label="Typospace home">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="36" height="36" />
            <span>typospace<span className="brand-dot">.</span></span>
          </a>
          <div className="header-actions">
            <button className="help-button" onClick={() => dialog.current.showModal()}>
              <CircleHelp size={17} /> <span>How it works</span>
            </button>
          </div>
        </div>
      </header>

      <main className="page-width">
        <section className="hero" aria-labelledby="page-title">
          <div>
            <h1 id="page-title">Words within <em>reach.</em></h1>
            <p>Explore the words one slip away on a phone keyboard.</p>
          </div>
          <button className="example-button" onClick={resetExample}><RotateCcw size={15} /> Load example</button>
        </section>

        <div className="workspace">
          <section className="card word-controls" aria-labelledby="word-controls-title">
            <h2 id="word-controls-title"><Search size={19} /> Find a word</h2>
            <WordField id="source-word" title="Starting word" value={source} onChange={updateSource} icon={Search} />
            <WordField id="compare-word" title="Compare with" value={comparison} onChange={updateComparison} icon={ArrowLeftRight}
              placeholder={closest ?? 'Closest match'}
              description={autoCompare && closest ? `Automatically comparing with ${closest}. Type to choose another word.` : undefined}
            />
            {changedWordOutsideDictionary && <p className="dictionary-note">“{second}” is outside the suggestion dictionary.</p>}
          </section>

          <section className="card neighbor-card" aria-labelledby="neighbors-title">
            <div className="neighbor-heading">
              <div>
                <h2 id="neighbors-title">Nearest neighbors</h2>
                <p>{first ? `Same-length words near ${first}` : 'Enter a word to see its neighbors.'}</p>
              </div>
              {neighbors.length > 0 && <span className="neighbor-count">{neighbors.length}</span>}
            </div>
            {neighbors.length ? (
              <>
                <div className="neighbor-columns" aria-hidden="true"><span>WORD</span><span>LIKELIHOOD</span></div>
                <ol className="neighbor-list">
                  {neighbors.map(({ word, likelihood }, index) => (
                    <li key={word}>
                      <button className={word === second ? 'active' : ''} aria-label={`${word}, ${formatLikelihood(likelihood)} relative likelihood`} aria-pressed={word === second} onClick={() => updateComparison(word)}>
                        <span className="rank">{String(index + 1).padStart(2, '0')}</span>
                        <span className="neighbor-word">{word}</span>
                        <span className="neighbor-likelihood">{formatLikelihood(likelihood)}</span>
                        <ArrowUpRight className="neighbor-arrow" size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="neighbor-empty" role="status">
                {dictionaryError ? 'The word list could not load. Direct comparison is available.' :
                  !dictionary ? 'Loading the word list…' :
                  first ? 'No other words fit these tap bubbles.' :
                  'Try a word like SPACES or RIZZ.'}
              </p>
            )}
          </section>

          <div className="inspection">
            <section className="map-card" aria-labelledby="map-title">
              <div className="map-heading">
                <div>
                  <h2 id="map-title"><KeyboardIcon size={21} /> Keyboard map</h2>
                  <p>Mobile QWERTY</p>
                </div>
                <div className="map-controls" role="group" aria-label="Keyboard view">
                  <button aria-pressed={!showingRelief} onClick={() => setRelief(false)}><Grid2X2 size={14} /> Flat</button>
                  <button aria-pressed={showingRelief} disabled={flatOnly} onClick={() => setRelief(true)}><Box size={15} /> 3D</button>
                </div>
              </div>
              <Suspense fallback={<div className="keyboard-stage keyboard-loading" role="status">Loading keyboard…</div>}>
                <Keyboard focus={focus} relief={showingRelief} reducedMotion={reducedMotion} onSelectKey={selectKey} selectable={selectable} onFlatFallback={setFlatOnly} />
              </Suspense>
              <div className="map-footer">
                <div className="map-legend" aria-hidden="true">
                  <span><i className="source-dot" /> From</span>
                  <span><i className="target-dot" /> To</span>
                  <span><i className="match-dot" /> Match</span>
                </div>
                <span className="height-note"><Layers3 size={15} /> {showingRelief ? 'Height shows likelihood' : 'Top-down view'}</span>
              </div>
            </section>

            <section className="card comparison-card" aria-labelledby="comparison-title">
              <div className="comparison-heading">
                <div>
                  <h2 id="comparison-title">Word comparison</h2>
                  <p>{result?.changes.length
                    ? `${result.changes.length} of ${first.length} letters changed. Select a letter to explore its position.`
                    : result ? 'Both words are the same.' : 'Enter two words of the same length to compare them.'}</p>
                </div>
                {result && (
                  <div className={`score ${result.likelihood === null ? 'outside' : ''}`} aria-live="polite">
                    {result.likelihood === null ? <span>Outside tap radius</span> : <><strong>{formatLikelihood(result.likelihood)}</strong><span>Relative likelihood</span></>}
                  </div>
                )}
              </div>
              {result && <>
                <WordAlignment first={first} second={second} result={result} selected={focus?.index}
                  onSelect={(index) => setSelection({ index, field: 'source' })}
                />
                <div className="comparison-details">
                  <div className="path-readout" aria-live="polite">
                    {change ? <>
                      <CornerDownRight className="path-icon" size={17} aria-hidden="true" />
                      <span className="path-letters">{change.from} <ArrowRight size={13} aria-label="to" /> {change.to}</span>
                      <span className="tap-detail">
                        {Number(change.distance.toFixed(2))} key {change.distance === 1 ? 'spacing' : 'spacings'} <b>·</b>{' '}
                        {change.likelihood === null ? `limit ${typoRadius}` : `${formatLikelihood(change.likelihood)} relative likelihood`}
                      </span>
                    </> : focus?.matched ? <span><strong>{focus.letter}</strong> matches · 100% relative likelihood</span> : null}
                  </div>
                </div>
              </>}
            </section>
          </div>
        </div>
      </main>

      <footer className="site-footer page-width">
        <a href="https://github.com/vinod-r/typospace" target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14} /></a>
      </footer>
      <MethodDialog dialog={dialog} />
    </>
  );
}
