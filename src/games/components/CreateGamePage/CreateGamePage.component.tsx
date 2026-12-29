import { ILeagueWithMembers } from 'store/leagues/types';
import { FC, useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { API } from 'aws-amplify';
import { useSelector } from 'react-redux';
import { useHistory } from 'react-router-dom';
import { Button, Grid, makeStyles } from '@material-ui/core';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import shuffle from 'lodash.shuffle';
import { handleRootErrors, RootError, InputField, SelectField, CheckboxField } from 'form/components';
import { useDelayedFormValidation } from 'form/hooks';
import { selectors as leagueSelectors } from 'store/leagues/slice';
import { GameMode, GameModeOptions, ICricketGameData, IGameData } from 'store/games/types';
import { calculatePlayerStats } from 'store/games/helpers';
import { hooks as gameHooks } from 'store/games/slice';

const Schema = Yup.object({
  gameMode: Yup.string().oneOf(Object.values(GameMode)).default(GameMode.OHONE),
  scoringNumbers: Yup.array()
    .of(Yup.number().default(0))
    .required('Set playable numbers')
    .default([20, 19, 18, 17, 16, 15, 25]),
  seasonId: Yup.string().default('current'),
  goal: Yup.number().required('Goal is required').min(1).default(301),
  players: Yup.array().of(Yup.string()).default([]),
  randomize: Yup.boolean().default(false),
}).required();
type SchemaType = Yup.InferType<typeof Schema>;
const emptyFormDefaults = Schema.getDefault();

const useStyles = makeStyles(() => ({
  formField: {
    maxWidth: 400,
  },
}));

export interface CreateGamePageProps {}

export const CreateGamePage: FC<CreateGamePageProps> = () => {
  const classes = useStyles();
  const history = useHistory();

  const selectedLeague = useSelector(leagueSelectors.selectSelectedLeague);
  const { data, loading, makeStale: makeGamesStale } = gameHooks.useMonitoredData();
  const { formikValidationProps, onSubmit: onFormSubmit } = useDelayedFormValidation<SchemaType>();

  const leagueKey = selectedLeague?.leagueKey;
  const [roster, setRoster] = useState<ILeagueWithMembers>();
  const [failed, setFailed] = useState(false);
  // The persisted league may predate another member's roster changes.
  useEffect(() => {
    if (!leagueKey) return;
    let cancelled = false;
    setFailed(false);
    API.get('leagues', `/leagues/${leagueKey}`, {})
      .then((league: ILeagueWithMembers) => {
        if (!cancelled) setRoster(league);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [leagueKey]);

  if (failed) return <p role="alert">Could not load members. Refresh or choose another league.</p>;
  if (!roster || roster.leagueKey !== leagueKey) return <p>Loading members…</p>;

  return (
    <Formik
      {...formikValidationProps}
      initialValues={emptyFormDefaults}
      validationSchema={Schema}
      onSubmit={handleRootErrors(async (values) => {
        const saveGameId = uuid();
        if (values.gameMode === GameMode.CRICKET) {
          const cricketGame: Partial<ICricketGameData> = {
            config: {
              datePlayed: new Date().getTime(),
              players: values.randomize ? shuffle([...values.players]) : values.players,
              scoringNumbers: values.scoringNumbers,
            },
          };

          history.replace(`/cricket`, cricketGame);
        } else {
          const gameData: IGameData = {
            config: {
              datePlayed: new Date().getTime(),
              goal: values.goal,
              players: values.randomize ? shuffle([...values.players]) : values.players,
              forfeits: [],
            },
            rounds: [{}],
            playerStats: {},
          };
          calculatePlayerStats(gameData);
          await API.put('leagues', `/leagues/${selectedLeague?.leagueKey}/games/${saveGameId}`, {
            body: {
              ...gameData,
              seasonId:
                values.seasonId === 'current'
                  ? data.currentSeasonId
                  : values.seasonId === 'none'
                  ? null
                  : values.seasonId,
            },
          });
          makeGamesStale();

          history.replace(`/game/${saveGameId}`);
        }
      })}
    >
      {(formProps) => (
        <Form onSubmit={onFormSubmit(formProps)}>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <RootError formProps={formProps} />
            </Grid>
            <Grid item xs={12}>
              <SelectField field="gameMode" label="Game Mode" options={GameModeOptions} className={classes.formField} />
            </Grid>
            {formProps.values.gameMode === GameMode.OHONE && (
              <Grid item xs={12}>
                <InputField field="goal" label="Goal" type="number" className={classes.formField} />
              </Grid>
            )}
            {formProps.values.gameMode === GameMode.OHONE && (
              <Grid item xs={12}>
                <SelectField
                  field="seasonId"
                  label="Season"
                  className={classes.formField}
                  options={[
                    {
                      value: 'current',
                      label: data.currentSeasonId
                        ? `Current (${data.seasons.find((s) => s.id === data.currentSeasonId)?.name})`
                        : 'No season',
                    },
                    ...(data.currentSeasonId ? [{ value: 'none', label: 'No season' }] : []),
                    ...data.seasons
                      .filter((s) => s.id !== data.currentSeasonId)
                      .map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              </Grid>
            )}
            {formProps.values.gameMode === GameMode.CRICKET && (
              <Grid item xs={12}>
                <SelectField
                  field="scoringNumbers"
                  label="Numbers to play"
                  options={
                    [...Array.from(Array(21).keys()), 25].map((number) => ({ value: number, label: `${number}` })) ?? []
                  }
                  multiple
                  className={classes.formField}
                />
              </Grid>
            )}
            <Grid item xs={12}>
              <SelectField
                field="players"
                label="Players"
                options={roster.membership
                  .filter((member) => !member.inactive)
                  .map((member) => ({ value: member.email, label: member.email }))}
                multiple
                className={classes.formField}
              />
            </Grid>
            <Grid item xs={12}>
              <CheckboxField field="randomize" label="Randomize players" />
            </Grid>
            <Grid item xs={12}>
              <Button variant="contained" color="primary" type="submit" disabled={loading || formProps.isSubmitting}>
                Create game
              </Button>
            </Grid>
          </Grid>
        </Form>
      )}
    </Formik>
  );
};
