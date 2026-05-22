# CRN Simulator

This folder contains a browser-based simulator for the cross-immunoreactivity network (CRN) model used in the paper. The app allows a user to define or edit a network, run the model interactively, and inspect the resulting node classifications and steady-state values [1][2].

## What the simulator does

- Builds and edits a CRN in the browser.
- Runs the primary model logic from the paper on the chosen network.
- Computes steady-state viral and immune values for each node.
- Classifies nodes as persistent, central (formerly altruistic), neutral, or transient based on the simulation output [1][2].

## Files

- `index.html` — application structure and explanatory text [2]
- `styles.css` — visual styling, layout, and theme rules [3]
- `app.js` — simulation logic, network interactions, and node classification behavior [1]

## How to use

1. Open `index.html` in a browser, or serve the folder with a simple local web server.
2. Create or modify the network structure in the interface.
3. Enter simulation parameters.
4. Run the simulation.
5. Inspect the resulting node classifications, steady-state values, and plots shown in the app [1][2].
