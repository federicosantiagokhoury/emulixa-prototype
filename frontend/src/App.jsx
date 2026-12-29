import { useState } from 'react'
import heroImg from './assets/hero.png'
import './App.css'
import FormulationCard from './FormulationCard'
import formulations from './data/formulations.json'
import FormulationComparison from './FormulationComparison'
import FucoPolWorkspace from './fucopol/FucoPolWorkspace'

function ShampooWorkspace() {
  const [selectedId, setSelectedId] = useState(
    formulations.find(formulation => formulation.Stability_Test === true)?.ID ?? null
  )
  const [comparisonId, setComparisonId] = useState(null)
  const [showTestedOnly, setShowTestedOnly] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const testedFormulations = formulations.filter(
    formulation => formulation.Stability_Test === true
  )
  const filteredByStability = showTestedOnly
    ? testedFormulations
    : formulations

  const visibleFormulations = filteredByStability.filter(formulation =>
    String(formulation.ID)
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())
  )
  const formulationCount = visibleFormulations.length
  const displayLimit = 5
  const totalPages = Math.ceil(formulationCount / displayLimit)
  const startIndex = (currentPage - 1) * displayLimit
  const endIndex = startIndex + displayLimit
  const paginatedFormulations = visibleFormulations.slice(startIndex, endIndex)
  const selectedFormulation = visibleFormulations.find(
    formulation => formulation.ID === selectedId
  ) ?? visibleFormulations[0] ?? null


  return (
    <>
      <section id="center">
        <div className="hero">
          <img 
            src={heroImg}
            className="base"
            width="170"
            height="179"
            alt="Emulixa"
          />
        </div>
        <div>
          <h1>Welcome to Emulixa</h1>

          <input
            type="text"
            placeholder="Search by formulation ID..."
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value)
              setCurrentPage(1)
            }}
          />

          <button onClick={() => {
            setShowTestedOnly(false)
            setSelectedId(formulations[0]?.ID ?? null)
            setCurrentPage(1)
          }}>
            All Formulations 
          </button>

          <button onClick={() => {
            setShowTestedOnly(true) 
            setSelectedId(
              formulations.find(formulation => formulation.Stability_Test === true)?.ID ?? null
              )
              setCurrentPage(1)
              }}>
            Tested Only 
          </button>
          <p>
            Displaying {Math.min(displayLimit, formulationCount)} of {formulationCount} matching formulations
          </p>
          {formulationCount === 0 && (
            <p>
              No formulations match the current filter.
              Try selecting All Formulations.
            </p>
          )}
          {paginatedFormulations.map(formulation => (
            <div
              key={formulation.ID}
              className="formulation-selection"
            >
              <span>Formulation #{formulation.ID}</span>

              <button 
                onClick={() => setSelectedId(formulation.ID)}
              >
                View 
              </button>

              <button
                onClick={() => setComparisonId(formulation.ID)}
                disabled={formulation.ID === selectedFormulation?.ID}
              >
                Compare
              </button>
            </div>
          ))}
          {totalPages > 0 && (
          <div>
            <button
              onClick={() => setCurrentPage(page => page - 1)}
              disabled={currentPage === 1}
            >
              Previous
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage(page => page + 1)}
              disabled={currentPage >= totalPages}
            >
              Next 
            </button>
          </div>
        )}
        <div className="formulation-comparison">
          {selectedFormulation && (
            <div className="comparison-panel">
              <h3>Primary Formulation</h3>
              <FormulationCard formulation={selectedFormulation} />
            </div>
          )}

          {comparisonId !== null && (
            <div className="comparison-panel">
              <h3>Comparison Formulation</h3>

              {(() => {
                const comparisonFormulation = formulations.find(
                  formulation => formulation.ID === comparisonId 
                )

                return comparisonFormulation ? (
                  <> 
                    <FormulationCard formulation={comparisonFormulation} />

                    <button 
                      onClick={() => setComparisonId(null)}
                      className="remove-comparison"
                    >
                      Remove comparison 
                    </button>
                  </>
                ) : (
                  <p>Comparison formulation not found.</p>
                )
              })()}
          </div> 
         )}
        </div>

        {selectedFormulation &&
          comparisonId !== null &&
          comparisonId !== selectedFormulation.ID &&
          (() => {
            const comparisonFormulation = formulations.find(
              formulation => formulation.ID === comparisonId 
            );

            return comparisonFormulation ? (
              <FormulationComparison
                primary={selectedFormulation}
                comparison={comparisonFormulation}
              />
            ) : null;
          })()}
        </div>
      </section>
    </>
  )
}

function App() {
  const [workspace, setWorkspace] = useState('shampoo')

  return (
    <>
      <nav className="dataset-nav" aria-label="Dataset workspace">
        <button type="button" aria-pressed={workspace === 'shampoo'} onClick={() => setWorkspace('shampoo')}>
          Shampoo prototype
        </button>
        <button type="button" aria-pressed={workspace === 'fucopol'} onClick={() => setWorkspace('fucopol')}>
          Emulsion case study
        </button>
      </nav>
      {workspace === 'shampoo' ? <ShampooWorkspace /> : <FucoPolWorkspace />}
    </>
  )
}

export default App
