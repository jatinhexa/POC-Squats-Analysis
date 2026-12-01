# Overhead Squat Assessment POC

HexaCoder Technologies

A phone-first web app for gym trainers. It guides phone placement, checks the setup, records a **side view**
then a **front view** of one bodyweight overhead squat, lets the trainer retry and keep the best attempt,
and analyses both videos frame by frame on the phone with MediaPipe pose landmarks (2D, Kinovea-style).

- Plan and status: [PLAN.md](PLAN.md)
- Developer guide: [DEVELOPMENT.md](DEVELOPMENT.md)
- Measurement definitions: [docs/measurement-spec.md](docs/measurement-spec.md)
- Camera setup for the client's team: [docs/camera-setup.md](docs/camera-setup.md)

Quick start:
```powershell
npm install
npm run dev
```
