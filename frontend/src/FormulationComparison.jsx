import {
    BarChart,
    Bar,
    Rectangle,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    ReferenceLine
} from "recharts";

const ingredientNames = [
  "Texapon SB 3 KC",
  "Plantapon ACG 50",
  "Plantapon LC 7",
  "Plantacare 818",
  "Plantacare 2000",
  "Dehyton MC",
  "Dehyton PK 45",
  "Dehyton ML",
  "Dehyton AB 30",
  "Plantapon Amino SCG-L",
  "Plantapon Amino KG-L",
  "Dehyquart A-CA",
  "Luviquat Excellence",
  "Dehyquart CC6",
  "Dehyquart CC7 Benz",
  "Salcare Super 7",
  "Arlypon F",
  "Arlypon TT"
];

function FormulationComparison({ primary, comparison }) {
  const differences = ingredientNames
    .map((name) => {
      const primaryAmount = Number(primary[name] ?? 0);
      const comparisonAmount = Number(comparison[name] ?? 0);

      return {
        name,
        primaryAmount,
        comparisonAmount,
        difference: comparisonAmount - primaryAmount
      };
    })
    .filter(
      (ingredient) =>
        ingredient.primaryAmount !== 0 ||
        ingredient.comparisonAmount !== 0
    )
    .sort(
        (a, b) =>
            Math.abs(b.difference) - Math.abs(a.difference)
    );

    const sharedIngredients = differences.filter(
        ingredient =>
            ingredient.primaryAmount > 0 &&
            ingredient.comparisonAmount > 0
    ).length;

    const primaryOnly = differences.filter(
        ingredient =>
            ingredient.primaryAmount > 0 &&
            ingredient.comparisonAmount === 0
    ).length;

    const comparisonOnly = differences.filter(
        ingredient =>
            ingredient.primaryAmount === 0 &&
            ingredient.comparisonAmount > 0
    ).length;

    const largestChange = differences[0] ?? null;

  return (
    <div className="ingredient-comparison">
      <h3>Ingredient Difference Analysis</h3>
      <div className="comparison-summary">
        <p>Shared ingredients: {sharedIngredients}</p>
        <p>Only in primary: {primaryOnly}</p>
        <p>Only in comparison: {comparisonOnly}</p>

        <p>
            Largest concentration change:{" "}
            {largestChange
              ? `${largestChange.name} (${largestChange.difference > 0 ? "+" : ""}${largestChange.difference.toFixed(2)} pp)`
              : "No recorded ingredients"}
        </p>
      </div>

      <div className="comparison-chart">
        <h3>Ingredient Concentration Changes</h3>

        <p>
            Changes from Formulation #{primary.ID} to 
            Formulation #{comparison.ID} (percentage points)
        </p>

        <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart 
                  data={differences}
                  layout="vertical"
                  margin={{ top: 10, right: 40, left: 30, bottom: 10 }}
                >
                    <CartesianGrid strokeDasharray="3 3" stroke="#44445c" />

                    <XAxis
                      type="number"
                      stroke="#c7c7e5"
                    />

                    <YAxis
                      type="category"
                      dataKey="name"
                      width={160}
                      tick={{ fill: "#c7c7e5", fontSize: 12 }}
                    />

                    <Tooltip
                      formatter={(value) => [
                        `${Number(value).toFixed(2)} pp`,
                        "Concentration change"
                      ]}
                    />

                    <ReferenceLine x={0} stroke="#ffffff" />

                    <Bar 
                    dataKey="difference"
                    shape={(props) => (
                        <Rectangle 
                          {...props}
                          fill={
                            differences[props.index]?.difference >= 0
                              ? "#34d399"
                              : "#fb7185"
                          }
                        />
                      )}
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
      </div>

      <p>
        Comparing Formulation #{primary.ID} with
        Formulation #{comparison.ID}
      </p>

      <table>
        <thead>
          <tr>
            <th>Ingredient</th>
            <th>#{primary.ID} (% w/w)</th>
            <th>#{comparison.ID} (% w/w)</th>
            <th>Change (pp)</th>
          </tr>
        </thead>

        <tbody>
          {differences.map((ingredient) => (
            <tr key={ingredient.name}>
              <td>{ingredient.name}</td>

              <td>{ingredient.primaryAmount.toFixed(2)}</td>

              <td>{ingredient.comparisonAmount.toFixed(2)}</td>

              <td>
                {ingredient.difference > 0 ? "+" : ""}
                {ingredient.difference.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default FormulationComparison;