# Reed repository instructions

Update the relevant documentation in the same change as any change to user-visible behavior, API contracts, configuration, data, permissions, or release procedures. Use the documentation index to find the existing guide for the change. When Android navigation or labels change, check the learner guide and the English and Myanmar support guidance. [Documentation maintenance](docs/README.md#keeping-docs-current)

Update the roadmap when a milestone changes scope, priority, or verification status. Record what was tested, where, and against which build or commit when available. Link new evidence from the roadmap and preserve dated results in the phase and audit records. [Development roadmap](docs/ROADMAP.md)

Push all new maintenance and release changes primarily to the client production repository (`https://github.com/Arkotthelegend/appwa.git`, local remote `client`, configured as `main`'s default upstream). The active production Render services (`https://reed-qj0p.onrender.com` and `https://reed-admin-syuu.onrender.com`) deploy manually from `Arkotthelegend/appwa`. Only sync to the personal archive remote `origin` (`https://github.com/AungPhyoeNaing/reed.git`) when explicitly requested.
