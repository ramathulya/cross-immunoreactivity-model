"""
CRN_model.py
------------
Core ODE model for viral quasispecies dynamics on Cross-Reactive Networks (CRN).

Each viral variant is modeled as a node in a directed network. Edges represent
cross-reactive immune responses between variants. The system tracks viral loads
x_i(t) and immune responses r_i(t) for each variant i over time.

At steady state, variants are classified as:
  - Altruistic  : low viral load, high immune response (blue shades)
  - Persistent  : high viral load, low immune response (red shades)
  - Inactive    : low viral load, low immune response (yellow shades)
  - Neutral     : high viral load, high immune response (gray shades)
"""

import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cm as cm
import networkx as nx
from scipy import integrate
import time


def CRN_model(z, t, pars):
    """
    ODE right-hand side for the CRN model.

    Parameters
    ----------
    z    : array of length 2*N — [x_1,...,x_N, r_1,...,r_N]
    t    : float — current time (required by odeint)
    pars : dict — model parameters (see network_dynamics for keys)

    Returns
    -------
    dzdt : array of length 2*N — time derivatives
    """
    N = pars['N']
    U = pars['U']  # Immune neutralization matrix
    V = pars['V']  # Cross-reactive stimulation matrix

    x = z[:N]
    r = z[N:]

    dxdt = np.zeros(N)
    drdt = np.zeros(N)

    for i in range(N):
        dxdt[i] = pars['f'][i] * x[i] - pars['p'] * x[i] * sum(U[n, i] * r[n] for n in range(N))
        drdt[i] = (pars['c'] * sum(x[l] * V[l, i] * r[i] / sum(V[l, k] * r[k] for k in range(N))
                                   for l in range(N))
                   - pars['b'] * r[i])

    return np.concatenate((dxdt, drdt))


def get_strain_colors(classifications):
    """
    Assign a unique, reproducible color shade to each variant based on its type.

    Color families:
      altruistic → Blues, persistent → Reds,
      inactive   → Yellows, neutral  → Greys

    Parameters
    ----------
    classifications : dict with keys 'altruistic', 'persistent', 'inactive', 'neutral',
                      each mapping to a list of 1-indexed variant numbers.

    Returns
    -------
    colors : dict mapping 1-indexed variant number → RGBA color
    """
    cmaps = {
        'altruistic': cm.Blues,
        'persistent': cm.Reds,
        'inactive':   cm.YlOrBr,
        'neutral':    cm.Greys,
    }

    colors = {}
    for strain_type, indices in classifications.items():
        n = len(indices)
        if n == 0:
            continue
        # Sample evenly spaced shades, avoiding too-light and too-dark extremes
        shades = cmaps[strain_type](np.linspace(0.4, 0.85, max(n, 1)))
        for idx, shade in zip(indices, shades):
            colors[idx] = shade

    return colors


def network_dynamics(G, f, tf, p=2, c=1, b=3, alpha=2/3, K=2, t_points=500):
    """
    Simulate the CRN ODE system on network G, classify variants, and plot results.

    Parameters
    ----------
    G        : networkx DiGraph — network of viral variants
    f        : list of floats — replication fitness of each variant
    tf       : float — simulation end time
    p        : float — immune killing rate (default 2)
    c        : float — immune stimulation rate (default 1)
    b        : float — immune decay rate (default 3)
    alpha    : float — cross-reactivity strength (default 2/3)
    K        : int   — cross-reactivity exponent (default 2)
    t_points : int   — number of time points (default 500)

    Returns
    -------
    y : array (t_points x 2N) — simulation output
    """
    N = G.number_of_nodes()
    A = nx.adjacency_matrix(G).todense()
    I = np.identity(N)

    pars = {
        'N':    N,
        'f':    f,
        'p':    p,
        'c':    c,
        'b':    b,
        'alpha': alpha,
        'K':    K,
        'beta': alpha ** K,
        'U':    I + (alpha ** K) * A.T,  # Immune neutralization matrix
        'V':    I + alpha * A,            # Cross-reactive stimulation matrix
    }

    # Initial conditions
    x0_viral  = 0.01  * np.ones(N)
    r0_immune = 0.001 * np.ones(N)
    x0 = np.concatenate((x0_viral, r0_immune))
    t  = np.linspace(0, tf, num=t_points)

    # Simulate
    start_time = time.time()
    y = integrate.odeint(CRN_model, x0, t, args=(pars,))
    print("--- %.3f seconds ---" % (time.time() - start_time))

    # Classify variants at steady state
    viral_fin  = y[-1][:N]
    immune_fin = y[-1][N:]

    nodes = list(G.nodes())

    altruistic, persistent, inactive, neutral = [], [], [], []
    for i in range(N):
        node = nodes[i]
        x, r = viral_fin[i], immune_fin[i]
        if x <= 0.01 and r >= 0.01:
            altruistic.append(node)
        elif x > 0.01 and r <= 0.01:
            persistent.append(node)
        elif x < 0.01 and r <= 0.01:
            inactive.append(node)
        else:
            neutral.append(node)
        classifications = {
            'altruistic': altruistic,
            'persistent': persistent,
            'inactive':   inactive,
            'neutral':    neutral,
        }
    colors = get_strain_colors(classifications)

    # --- Network graph ---
    pos = nx.spring_layout(G)
    plt.figure()
    nx.draw_networkx_edges(G, pos, arrowstyle='-|>', arrowsize=50, width=2.0)
    for strain_type, label in [('altruistic', 'Altruistic'), ('persistent', 'Persistent'),
                                ('inactive', 'Inactive'), ('neutral', 'Neutral')]:
        indices = classifications[strain_type]
        if indices:
            nx.draw_networkx_nodes(G, pos, nodelist=indices,
                                   node_color=[colors[i] for i in indices],
                                   node_size=1000, label=label)
    nx.draw_networkx_labels(G, pos)
    plt.legend(markerscale=0.3)

    # --- Time series ---
    fig, (ax1, ax2) = plt.subplots(2, figsize=(8, 6))
    fig.suptitle('Initial value = ('+str(x0_viral[0])+', '+str(r0_immune[0])+') \n Parameters: f = '+str(pars['f']))
    for i in range(N):
        node = nodes[i]
        ax1.plot(t, y[:, i], label='x'+str(node), color=colors[node])
        ax2.plot(t, y[:, N+i], label='r'+str(node), color=colors[node])
    ax1.legend()
    ax2.set_ylabel('Immune response')
    ax2.set_xlabel('Time')
    ax2.legend()
    plt.tight_layout()

    return y
