import { FC, useMemo } from 'react';
import { v4 as uuid } from 'uuid';
import { API } from 'aws-amplify';
import { useSelector } from 'react-redux';
import { useHistory } from 'react-router-dom';
import { Box, Button, Chip, Grid, makeStyles } from '@material-ui/core';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import shuffle from 'lodash.shuffle';
import { handleRootErrors, RootError, InputField, SelectField, CheckboxField } from 'form/components';
import { useDelayedFormValidation } from 'form/hooks';
import { selectors as leagueSelectors } from 'store/leagues/slice';
import { GameMode, GameModeOptions, ICricketGameData, IGameData } from 'store/games/types';
import { calculatePlayerStats } from 'store/games/helpers';
import { hooks as gameHooks, selectors as gamesSelectors } from 'store/games/slice';
import { DEFAULT_ELO } from 'store/games/elo';
import { playerUtils } from 'shared/utils';
import { formatNumber } from 'shared/utils/numbers';
import { usePlayerColors } from 'scoreboard/hooks';

const Schema = Yup.object({
  gameMode: Yup.string().oneOf(Object.values(GameMode)).default(GameMode.OHONE),
  scoringNumbers: Yup.array().of(Yup.number().default(0)).required('Set playable numbers').default([20, 19, 18, 17, 16, 15, 25]),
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
  const playerDisplayNames = useSelector(leagueSelectors.selectPlayerDisplayMap);
  const { finalElo } = useSelector(gamesSelectors.selectEloHistory);
  const sortedMembers = useMemo(
    () =>
      [...(selectedLeague?.membership ?? [])].sort(
        (a, b) => (finalElo?.[b.email] ?? DEFAULT_ELO) - (finalElo?.[a.email] ?? DEFAULT_ELO),
      ),
    [selectedLeague, finalElo],
  );
  const memberEmails = useMemo(() => sortedMembers.map((member) => member.email), [sortedMembers]);
  const playerColors = usePlayerColors(memberEmails);
  const getDisplayName = (email: string) => playerDisplayNames?.[email] ?? playerUtils.displayName(email);
  const { makeStale: makeGamesStale } = gameHooks.useMonitoredData();
  const { formikValidationProps, onSubmit: onFormSubmit } = useDelayedFormValidation<SchemaType>();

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
            body: gameData,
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
              <SelectField
                field="gameMode"
                label="Game Mode"
                options={
                  GameModeOptions
                }
                className={classes.formField}
              />
            </Grid>
            {formProps.values.gameMode === GameMode.OHONE && (<Grid item xs={12}>
              <InputField field="goal" label="Goal" type="number" className={classes.formField} />
            </Grid>)}
            {formProps.values.gameMode === GameMode.CRICKET && (<Grid item xs={12}>
              <SelectField
                field="scoringNumbers"
                label="Numbers to play"
                options={
                  [...Array.from(Array(21).keys()), 25].map((number) => ({ value: number, label: `${number}` })) ?? []
                }
                multiple
                className={classes.formField}
              />
            </Grid>)}
            <Grid item xs={12}>
              <SelectField
                field="players"
                label="Players"
                options={sortedMembers.map((member) => ({
                  value: member.email,
                  label: `${getDisplayName(member.email)} (${formatNumber(finalElo?.[member.email] ?? DEFAULT_ELO, 1)})`,
                  style: {
                    borderLeft: `4px solid ${playerColors[member.email] ?? '#808080'}`,
                    paddingLeft: 12,
                  },
                }))}
                renderValue={(selected) => (
                  <Box display="flex" flexWrap="wrap" style={{ gap: 4 }}>
                    {(selected as string[]).map((email) => (
                      <Chip
                        key={email}
                        label={getDisplayName(email)}
                        size="small"
                        variant="outlined"
                        style={{
                          borderColor: playerColors[email] ?? '#808080',
                          borderWidth: 2,
                        }}
                      />
                    ))}
                  </Box>
                )}
                multiple
                className={classes.formField}
              />
            </Grid>
            <Grid item xs={12}>
              <CheckboxField field="randomize" label="Randomize players" />
            </Grid>
            <Grid item xs={12}>
              <Button variant="contained" color="primary" type="submit" disabled={formProps.isSubmitting}>
                Create game
              </Button>
            </Grid>
          </Grid>
        </Form>
      )}
    </Formik>
  );
};
